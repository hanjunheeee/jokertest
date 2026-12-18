// 밤 턴 순서 파일
// 역할 턴 열기·마감·닫기(다 고르면 5초 뒤, 빈 턴은 고른 척) + 밤 턴 순서 시작·멈춤, 낮 타이머·밤 마무리·이탈·핸들러가 씀
// 다 돌면 밤 마무리는 phaseHooks로 부름 (finalize가 이 파일을 require해서 고리 막기)
const gameSessionCore = require('../../../../game-core/gameSession')
const { isolate, isolateOr, tryOr } = require('../../../common/isolate')
const { NIGHT_TURN_STAGES, PHASE_RETRY_DELAY_MS, PHASE_RETRY_MAX } = require('../../core/constants')
const { nightTurnRuns, phaseHooks } = require('../../core/state')
const {
    pickTimerFns,
    setRunTimer,
    clearRunTimer,
    computeEmptyTurnDelayMs,
    resolveNightTurnDurationMs,
    fillAbstentions,
} = require('../../core/timers')
const { emitToGameChannel } = require('../../delivery/broadcast')
const { isCurrentNightRun, isSubmittingNightTurn } = require('./checks')
const { pullRunDeadline, announceSettleStarted } = require('../settle')

// 밤 턴 방송, 던져도 턴 진행은 계속
// 방송 내용 만들기도 감쌈 (타이머 콜백 안이라 밖에서 던지면 프로세스가 꺼짐, 2026-12-17)
function emitNightTurnEvent(run, event, buildPayload) {
    isolate('[밤 턴 방송 실패]', { code: 'DELIVERY_ERROR', event, gameId: run.session.id },
        () => emitToGameChannel(run.io, run.session, event, buildPayload()))
}

// 역할 결과 확정, 던지면 실패 결과로 바꿈 (턴 진행이 예외로 끊기지 않게)
function completeNightRoleSafely(session, role) {
    return tryOr({ ok: false, code: 'ROLE_COMPLETE_UNEXPECTED_ERROR' }, () => gameSessionCore.completeNightRole(session, role))
}

// 타이머 쪽 확정 실패 때 잠깐 뒤 다시 (최대 PHASE_RETRY_MAX번, 밤이 타이머 없이 멈추지 않게), 걸었으면 true
function retryNightStepLater(run, label, fields, retry) {
    if ((run.retries ?? 0) >= PHASE_RETRY_MAX) {
        console.error(label, { code: 'RETRY_EXHAUSTED', ...fields })
        return false
    }
    run.retries = (run.retries ?? 0) + 1
    clearRunTimer(run)
    setRunTimer(run, retry, PHASE_RETRY_DELAY_MS)
    return true
}

// 밤 마무리 부르기: 실패면 잠깐 뒤 다시 (run은 이미 지워져 있어 같은 시계로 따로 셈, BE-023)
// 겹친 마무리가 도는 중이면 그쪽에 맡김, 그사이 밤이 끝났거나 새 밤 run이 생겼으면 그만
function finalizeNightWithRetry(run, attempt = 0) {
    const { session } = run
    if (session.phase !== 'NIGHT' || session.dayIndex !== run.nightDayIndex) return
    if (nightTurnRuns.has(session.id)) return
    const result = isolateOr(null, '[밤 자동 마무리 실패]', { code: 'FINALIZE_ERROR', gameId: session.id },
        () => phaseHooks.finalizeNightForSession(run.io, session))
    if (result?.ok || result?.code === 'NIGHT_FINALIZE_IN_PROGRESS') return
    if (session.phase !== 'NIGHT' || session.nightResolution !== null) return
    if (attempt >= PHASE_RETRY_MAX) {
        console.error('[밤 자동 마무리 실패]', { code: 'RETRY_EXHAUSTED', gameId: session.id, lastCode: result?.code })
        return
    }
    // run은 이미 장부에서 빠져 끌 사람은 없음, 판이 끝나면 다음 부름 첫 줄에서 그냥 돌아감 → unref만 (서버 종료 안 막게)
    setRunTimer(run, () => finalizeNightWithRetry(run, attempt + 1), PHASE_RETRY_DELAY_MS)
}

// 다음 역할 턴 열기: 판에 없는 역할은 확정만 하고 건너뜀, 다 돌았으면 밤 마무리
function advanceNightTurn(run) {
    const { session } = run
    // 지난 run·밤 끝남·다른 밤이면 안 엶 (늦게 온 호출)
    if (!isCurrentNightRun(run)) return
    if (session.phase !== 'NIGHT') return
    if (session.dayIndex !== run.nightDayIndex) return
    run.index += 1
    // 판에 없는 역할도 확정은 함 (밤 판정이 네 역할 다 끝났는지 봄), 실패면 진행 멈춤
    const activeTurnOrder = gameSessionCore.getNightTurnOrder(session)
    while (run.index < gameSessionCore.NIGHT_TURN_ORDER.length
        && !activeTurnOrder.includes(gameSessionCore.NIGHT_TURN_ORDER[run.index])) {
        const absentRole = gameSessionCore.NIGHT_TURN_ORDER[run.index]
        const completed = completeNightRoleSafely(session, absentRole)
        if (!completed.ok) {
            console.error('[밤 부재 역할 확정 실패]', { code: completed.code, role: absentRole, gameId: session.id })
            // 이 역할부터 다시 열게 한 칸 되돌리고 잠깐 뒤 다시 (멈춘 채 두지 않음)
            run.index -= 1
            retryNightStepLater(run, '[밤 부재 역할 확정 실패]', { role: absentRole, gameId: session.id },
                () => advanceNightTurn(run))
            return
        }
        run.index += 1
    }
    // 다 돌았으면 run 멈추고 밤 마무리 (실패면 잠깐 뒤 다시)
    if (run.index >= gameSessionCore.NIGHT_TURN_ORDER.length) {
        stopNightTurnSequence(session.id)
        // 밤 마무리는 night/finalize 것을 주입받아 부름 (require 고리 막기)
        finalizeNightWithRetry(run)
        return
    }

    // 여기부터 진짜 바뀜: 이 역할 턴 열고 마감 시각 방송 (다시 해 보기 횟수는 턴마다 새로)
    run.retries = 0
    const role = gameSessionCore.NIGHT_TURN_ORDER[run.index]
    session.nightTurnRole = role
    run.stage = NIGHT_TURN_STAGES.SUBMITTING
    const durationMs = resolveNightTurnDurationMs(run, role)
    const deadline = run.nowFn() + durationMs
    run.deadline = deadline
    // 판에도 마감 시각 적어 둠 (새로고침 스냅샷이 화면 타이머용으로 실음)
    session.nightTurnDeadline = deadline
    emitNightTurnEvent(run, 'night_turn_started', () => gameSessionCore.buildNightTurnStartedPayload(session, role, deadline))

    // 산 행동자 없는 턴은 2~10초 무작위 뒤 "고른 척" (역할 전멸이 새지 않게, 사용자 결정 2026-12-17 안 C)
    // 처음부터 빈 턴인지 적어 둠 (도중에 낼 사람이 다 빠진 턴과 가르려고, run에만 둠 → 방송·스냅샷엔 안 실림)
    // 무작위가 차례 길이보다 길면 마감 때 부름 → 남은 0초라 당김 없이 원래 마감에 닫힘
    run.emptyFromStart = gameSessionCore.getAliveActorUuidsForRole(session, role).length === 0
    if (run.emptyFromStart) {
        setRunTimer(run, () => fakePickEmptyNightTurn(run, role),
            Math.min(computeEmptyTurnDelayMs(run.randomFn), durationMs))
        return
    }

    // 마감 타이머 걸고, 벌써 다 낸 상태면 5초 뒤로 당김
    setRunTimer(run, () => expireNightTurn(run, role), durationMs)
    settleNightTurnIfComplete(session.id)
}

// 밤 턴 마감: 안 낸 사람은 기권으로 채운 뒤 턴 닫음 (끊긴 사람도 기권, 끊김 유예는 따로 60초)
function expireNightTurn(run, role) {
    const { session } = run
    if (!isSubmittingNightTurn(run, role)) return

    fillAbstentions(
        gameSessionCore.getAliveActorUuidsForRole(session, role),
        (actorUuid) => session.nightActions.has(actorUuid),
        (actorUuid) => gameSessionCore.submitNightAction(actorUuid, session.id, null),
        '[밤 턴 만료 기권 기록 실패]',
        session.id,
    )

    endNightTurn(run, role)
}

// 역할 턴 닫기: 결과 확정 → 턴 끝 방송 → 바로 다음 턴 (능력 결과는 밤 끝 개인 결과로만 감)
function endNightTurn(run, role) {
    const { session } = run
    if (!isSubmittingNightTurn(run, role)) return

    // 확정 실패면 턴 안 닫고 잠깐 뒤 다시 (마감 타이머가 이미 지나 아무도 안 닫는 것 막기)
    const completed = completeNightRoleSafely(session, role)
    if (!completed.ok) {
        console.error('[밤 역할 확정 실패]', { code: completed.code, role, gameId: session.id })
        retryNightStepLater(run, '[밤 역할 확정 실패]', { role, gameId: session.id }, () => endNightTurn(run, role))
        return
    }

    // 여기부터 진짜 바뀜: 마감 타이머 끄고 턴 닫힘 표시, 지금 역할·마감 시각 비움
    clearRunTimer(run)
    run.deadline = null
    run.stage = NIGHT_TURN_STAGES.IDLE
    session.nightTurnRole = null
    session.nightTurnDeadline = null

    // 턴 끝 방송 뒤 기다림 없이 다음 역할 턴 열기
    emitNightTurnEvent(run, 'night_turn_ended', () => gameSessionCore.buildNightTurnEndedPayload(session, role))
    advanceNightTurn(run)
}

// 지금 역할 산 행동자가 다 골랐으면 턴 마감을 지금+5초로 당기고 판 전원에 알림, 당겼으면 새 마감 시각 (아니면 null)
// 1명이어도 같음, 5초 안엔 고른 대상 바꾸기 됨 (다시 내면 덮어씀, 5초는 다시 안 셈), 처음부터 빈 턴은 "고른 척" 타이머에 맡김
// 당긴 마감엔 바로 턴 닫기: 다 냈으니 기권 채울 것 없음
function settleNightTurnIfComplete(gameId) {
    const run = nightTurnRuns.get(gameId)
    if (!run) return null
    const { session } = run
    const role = gameSessionCore.getCurrentNightTurnRole(session)
    if (role === null || !isSubmittingNightTurn(run, role)) return null
    // 낼 사람이 도중에 다 빠진 턴(혼자 남은 차례 주인 탈락)도 5초로 당김: 안 당기면 모두 턴 끝까지 기다림
    if (gameSessionCore.getAliveActorUuidsForRole(session, role).length === 0) {
        if (run.emptyFromStart) return null
    } else if (!gameSessionCore.isRoleTurnComplete(session, role)) {
        return null
    }

    return pullNightTurnToSettle(run, role)
}

// 턴 마감을 지금+5초로 당기고 판 전원에 알림 (다 고름·빈 턴 고른 척이 같이 씀 → 밖에서 보는 사건·칸이 같음)
// 이 턴에 처음이고 남은 시간이 5초보다 길 때만 당김, 당겼으면 새 마감 시각 (아니면 null, 옛 타이머 그대로)
function pullNightTurnToSettle(run, role) {
    const pulled = pullRunDeadline(run, `NIGHT:${run.nightDayIndex}:${role}`)
    if (!pulled) return null
    // 판에도 당긴 마감 적어 둠 (새로고침 스냅샷이 줄어든 남은 시간 보임)
    run.session.nightTurnDeadline = pulled.deadline
    run.retries = 0
    setRunTimer(run, () => endNightTurn(run, role), pulled.delayMs)
    announceSettleStarted(run, 'NIGHT', role)
    return pulled.deadline
}

// 빈 턴 "고른 척": 산 사람이 이 시각에 다 고른 것과 같은 길로 5초 당김 (사용자 결정 2026-12-17 안 C)
// 남은 시간 5초 이하면 진짜처럼 당김·알림 없이 원래 마감에 닫음 → 빈 턴이 원래 차례 길이보다 길어지지 않음
// 판 끝·밤 끝·새 run·턴 닫힘 뒤 늦게 온 타이머는 그냥 돌아감
function fakePickEmptyNightTurn(run, role) {
    if (!isSubmittingNightTurn(run, role)) return
    if (pullNightTurnToSettle(run, role) !== null) return
    // 못 당김: 남은 시간 뒤 원래 마감 길로 닫음 (산 사람 0명이라 기권 채울 것 없음)
    clearRunTimer(run)
    const remainingMs = Number.isFinite(run.deadline) ? Math.max(0, run.deadline - run.nowFn()) : 0
    setRunTimer(run, () => expireNightTurn(run, role), remainingMs)
}

// 밤 턴 순서 시작: 밤마다 run 하나, 이미 있으면 그대로 (시계·타이머는 시험이 넣을 수 있음)
function startNightTurnSequence(io, session, deps = {}) {
    if (!session || session.phase !== 'NIGHT') return null
    const existing = nightTurnRuns.get(session.id)
    if (existing) return existing

    const run = {
        io,
        session,
        index: -1,
        timerId: null,
        deadline: null,
        nightDayIndex: session.dayIndex,
        stage: NIGHT_TURN_STAGES.IDLE,
        randomFn: deps.randomFn ?? Math.random,
        ...pickTimerFns(deps),
        durationMs: deps.turnDurationMs ?? null,
        // 다 고른 뒤 턴 닫기까지 시간 (시험만 넣음, 없으면 settle 5초)
        settleDelayMs: deps.settleDelayMs ?? null,
    }
    // 여기부터 진짜 바뀜: run 등록, 차례 진행 표시 (밤 판정이 차례 기록을 쓰게)
    nightTurnRuns.set(session.id, run)
    gameSessionCore.markNightSequenced(session)
    advanceNightTurn(run)
    return run
}

// 밤 턴 순서 멈춤: 밤 끝·판 끝·낮 전환·시험 초기화 때 타이머 끄고 run 지움
function stopNightTurnSequence(gameId) {
    const run = nightTurnRuns.get(gameId)
    if (!run) return
    clearRunTimer(run)
    run.deadline = null
    run.stage = NIGHT_TURN_STAGES.STOPPED
    nightTurnRuns.delete(gameId)
    // 지금 역할 표시·마감 시각도 지움 (다음 밤은 새 run이 다시 정함)
    delete run.session.nightTurnRole
    delete run.session.nightTurnDeadline
}

module.exports = {
    advanceNightTurn,
    endNightTurn,
    settleNightTurnIfComplete,
    startNightTurnSequence,
    stopNightTurnSequence,
}
