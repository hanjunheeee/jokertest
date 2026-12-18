// run 타이머 도구 파일
// run 시계·타이머 함수 고르기·끄기·밤 턴 시간 정하기 + 마감 때 기권 채우기, 밤 턴·낮·끊김 유예 run이 같이 씀
const gameSessionCore = require('../../../game-core/gameSession')
const { isolate } = require('../../common/isolate')
const { EMPTY_TURN_FAKE_PICK_MIN_MS, EMPTY_TURN_FAKE_PICK_MAX_MS } = require('./constants')
const { isE2eHooksEnabled } = require('../../../config/e2eHooks')
const e2eTimers = require('../../e2e/timers')

// run에 넣을 시계·타이머 함수: 시험이 넣은 것 먼저, 없으면 진짜 것 (부를 때마다 전역 값을 읽음)
// 브라우저 시험(E2E_HOOKS=1, 운영 아님)이면 기억하는 타이머 (시험이 단계를 바로 넘길 수 있게, 시간은 그대로)
function pickTimerFns(deps, nowFallback = Date.now) {
    const tracked = isE2eHooksEnabled()
    return {
        nowFn: deps.nowFn ?? nowFallback,
        setTimeoutFn: deps.setTimeoutFn ?? (tracked ? e2eTimers.trackedSetTimeout : setTimeout),
        clearTimeoutFn: deps.clearTimeoutFn ?? (tracked ? e2eTimers.trackedClearTimeout : clearTimeout),
    }
}

// run 시계로 타이머 걸기, 진짜 타이머면 unref (마감 타이머가 프로세스 종료를 안 막게)
function setRunTimer(run, fn, delayMs) {
    run.timerId = run.setTimeoutFn(fn, delayMs)
    if (typeof run.timerId?.unref === 'function') run.timerId.unref()
    return run.timerId
}

// run 타이머 끄고 비움 (늦게 온 옛 타이머가 턴·단계를 또 닫지 못하게, 지도 05-⑩)
function clearRunTimer(run) {
    if (run.timerId !== null) {
        run.clearTimeoutFn(run.timerId)
        run.timerId = null
    }
}

// 빈 턴 "고른 척" 시각: 턴 열린 뒤 2~10초 무작위 (역할 전멸이 새지 않게, 사용자 결정 2026-12-17)
// 차례 길이와 상관없음, 남은 시간이 5초 이하면 당김 없이 원래 마감은 부르는 쪽(밤 턴)이 진짜 당김 규칙으로 정함
// 예 무작위 0 → 2000, 0.5 → 6000, 1 → 10000 (숫자 아님·범위 밖이면 0~1로 자름)
function computeEmptyTurnDelayMs(randomFn = Math.random) {
    const raw = Number(randomFn())
    const bounded = Number.isFinite(raw) ? Math.min(Math.max(raw, 0), 1) : 0
    const span = EMPTY_TURN_FAKE_PICK_MAX_MS - EMPTY_TURN_FAKE_PICK_MIN_MS
    return EMPTY_TURN_FAKE_PICK_MIN_MS + Math.floor(span * bounded)
}

// 역할 턴 길이: 시험 주입 → 방 설정 역할별 → 방 설정 밤 공통 → 기본값 순서
function resolveNightTurnDurationMs(run, role) {
    if (run.durationMs !== null) return run.durationMs

    const timerSettings = run.session.timerSettings
    const roleSeconds = timerSettings?.roleNightActionTimes?.[role]
    if (Number.isInteger(roleSeconds) && roleSeconds > 0) return roleSeconds * 1000

    const fallbackSeconds = timerSettings?.nightActionTime
    if (Number.isInteger(fallbackSeconds) && fallbackSeconds > 0) return fallbackSeconds * 1000

    return gameSessionCore.NIGHT_TURN_DURATION_MS
}

// 마감까지 안 낸 사람은 기권으로 채움, 한 명 실패해도 나머지는 계속 (밤 턴·낮 투표 마감이 같이 씀)
function fillAbstentions(voterUuids, hasSubmitted, submitAbstain, label, gameId) {
    for (const voterUuid of voterUuids) {
        if (hasSubmitted(voterUuid)) continue
        isolate(label, { code: 'ABSTAIN_ERROR', uuid: voterUuid, gameId }, () => submitAbstain(voterUuid))
    }
}

module.exports = {
    pickTimerFns,
    setRunTimer,
    clearRunTimer,
    computeEmptyTurnDelayMs,
    resolveNightTurnDurationMs,
    fillAbstentions,
}
