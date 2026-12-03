// 판 스냅샷 파일
// 새로고침·재접속 때 보낼 판 전체 모습 + 사람별로 보이는 것만
// socket 쪽이 gameSession.js 통해서 판 다시 그릴 때 사용
const { buildPlayerThemeIndices, buildSettingsFields, buildProfileFields, buildViewerRoleFields } = require('../setup/startPayload')
const { PLAYER_THEME_PALETTE_SIZE } = require('../setup/constants')
const { getDayPhase } = require('../phase/day/state')
const { DAY_PHASES } = require('../phase/day/constants')
const { buildDayVoteResolvedPayload, buildPublicDayPhaseDeadlineField } = require('../phase/day/payloads')
const { computeHasActed, buildSelfFields, buildPublicProgress } = require('./progress')
const { buildPublicVoteReceiptCounts } = require('./voteReceipts')
const { buildNightResultAppliedPayload, buildPublicNightTurnTimerFields } = require('../phase/night/payloads')
const { buildTribunalVoteResolvedPayload } = require('../phase/tribunal/resolve')
const { buildPublicWinResult } = require('../result/winReveal')
const { normalizeGameId } = require('../core/registry/lookup')
const { isForfeitedFromSession, isForfeitNoticeDue, isForfeitedFromAnySession } = require('../queries/participation')
const { getPlayerGameId, getSessionById } = require('../queries/byId')

// 스냅샷에 낮·재판 칸 넣어도 되는지
function canIncludeVoteFields(session) {
    if (session.phase === 'DAY' || session.phase === 'TRIBUNAL') return true
    // 밤에도 실음: 낮 판정 뒤 새로고침해도 "왜 재판이 안 열렸나"가 보이게 (사용자 결정 2026-11-16, 밤엔 낮 판정 칸만)
    if (session.phase === 'NIGHT') return true
    // 끝난 판은 밤에 끝난 판만 뺌: 밤 결과 날짜가 지금 날짜와 같으면 밤에 끝남
    // 첫 밤 전(1일째 낮·재판)에 끝난 판은 밤 결과가 없어도 그날 투표·재판 칸을 실음
    if (session.phase === 'ENDED') {
        return !session.nightResolution || session.nightResolution.dayIndex !== session.dayIndex
    }
    return false
}

// 재판 마감 시각 칸: 재판 중이고 socket 재판 타이머가 적어 둔 값 있을 때만 (BE-003)
function buildPublicTribunalDeadlineField(session) {
    if (session?.phase !== 'TRIBUNAL') return {}
    const deadline = session.tribunalDeadline
    if (!Number.isFinite(deadline) || deadline <= 0) return {}
    return { tribunalDeadline: deadline }
}

// 지금 5초 당김 중 표시 칸: socket 마감 당기기가 판에 적어 둔 표시가 지금 단계·날짜·밤 차례 직업·마감과 다 같을 때만
// 새로고침해도 "5초 뒤 마감" 글·시간 바 펼침이 살아남게 (사용자 결정 2026-11-16), 단계가 넘어가면 저절로 안 맞아 안 실림
// 예 { phaseSettle: { phase: 'NIGHT', dayIndex: 1, role: 'JOKER', deadline: 1763280005000 } } (낮·재판은 role null)
function buildPublicPhaseSettleField(session, timerFields) {
    const mark = session.phaseSettle
    if (!mark || mark.phase !== session.phase || mark.dayIndex !== session.dayIndex) return {}
    // 스냅샷에 실리는 마감 칸과 견줌 (그 칸이 안 실리면 표시도 안 실음)
    const matchesDeadline = {
        DAY: getDayPhase(session) === DAY_PHASES.VOTE && timerFields.dayPhaseDeadline === mark.deadline,
        TRIBUNAL: timerFields.tribunalDeadline === mark.deadline,
        NIGHT: timerFields.nightTurnRole === mark.role && timerFields.nightTurnDeadline === mark.deadline,
    }[mark.phase]
    if (matchesDeadline !== true) return {}
    return { phaseSettle: { phase: mark.phase, dayIndex: mark.dayIndex, role: mark.role ?? null, deadline: mark.deadline } }
}

// 지난밤 내 개인 결과 칸 (경비원 조사·마녀사냥꾼 확인·광대 실패), 보는 사람 것만 (BE-036)
// 판정 순간 한 번만 보내서 새로고침·끊김이면 다시 못 보던 것
function buildSelfNightResultField(session, uuid) {
    const privateResults = session.nightResolution?.privateResults
    if (!(privateResults instanceof Map) || !privateResults.has(uuid)) return {}
    return { nightActionResult: { dayIndex: session.nightResolution.dayIndex, ...privateResults.get(uuid) } }
}

// 사람 목록 (역할 없음, 모두에게 같음)
function buildPublicPlayers(session) {
    const themeIndices = buildPlayerThemeIndices(session)
    return [...session.players.values()].map((player, index) => ({
        uuid: player.uuid,
        nickname: player.nickname,
        isAlive: player.alive,
        isParticipating: player.isParticipating !== false,
        membershipId: player.membershipId ?? null,
        themeIndex: themeIndices[index % PLAYER_THEME_PALETTE_SIZE],
        ...buildProfileFields(player),
    }))
}

// 오늘 낮 투표 결과·재판 칸 넣기 (넣어도 되는 단계인지는 부른 쪽이 봄)
function addVoteFields(session, fields) {
    // 오늘 낮 투표 결과 (누가 누굴 찍었는지는 빼고 숫자만)
    if (session.dayVoteResolution && session.dayVoteResolution.dayIndex === session.dayIndex) {
        const { round, outcome, tribunalTargetUuid, publicVoteCount, publicAbstainCount, revoteExcludedUuids } =
            buildDayVoteResolvedPayload(session, session.dayVoteResolution)
        fields.dayVoteResolution = {
            round,
            outcome,
            tribunalTargetUuid,
            publicVoteCount,
            publicAbstainCount,
            revoteExcludedUuids,
        }
    }

    // 밤엔 재판 칸 안 실음 (화면은 밤에 들어설 때 재판 상태를 지움, 실시간 알림 길과 같게)
    if (session.phase === 'NIGHT') return

    // 오늘 재판: 끝났으면 결과까지(표 수는 안 실음), 아직이면 피고만
    if (!session.tribunal || session.tribunal.dayIndex !== session.dayIndex) return
    if (session.tribunal.resolved) {
        const { defendantUuid, outcome, executedUuid } = buildTribunalVoteResolvedPayload(session)
        fields.tribunal = { defendantUuid, resolved: true, outcome, executedUuid }
    } else {
        fields.tribunal = { defendantUuid: session.tribunal.defendantUuid, resolved: false }
    }
}

// 보는 사람 기준 판 스냅샷 (내 역할·진행·투표·재판·밤 결과)
function buildSessionSnapshot(session, uuid) {
    const viewer = session.players.get(uuid)
    // 새로고침해도 타이머가 이어지게 낮·밤 차례·재판 마감 시각
    const timerFields = {
        ...buildPublicDayPhaseDeadlineField(session),
        ...buildPublicNightTurnTimerFields(session),
        ...buildPublicTribunalDeadlineField(session),
    }
    // 모두에게 같은 칸: 판 정보·사람 목록(역할 없음)·진행 표시
    const fields = {
        gameId: session.id,
        phase: session.phase,
        dayIndex: session.dayIndex,
        hostUuid: session.hostUuid ?? null,
        roomId: session.roomId ?? null,
        roomInstanceId: session.roomInstanceId ?? null,
        bootEpoch: session.bootEpoch ?? null,
        roomCode: session.roomCode ?? null,
        ...buildSettingsFields(session),
        participationRevision: session.participationRevision ?? 0,
        selfProgressSeq: session.selfProgressSeq ?? 0,
        // 낮이면 토론·투표 중 어느 쪽인지
        ...(session.phase === 'DAY' ? { dayPhase: getDayPhase(session) } : {}),
        ...timerFields,
        ...buildPublicPhaseSettleField(session, timerFields),
        players: buildPublicPlayers(session),
        // 나만 보는 칸: 내 역할·내가 이미 했는지·내가 낸 것
        self: {
            ...buildViewerRoleFields(session, viewer),
            hasActedThisPhase: computeHasActed(session, uuid),
            ...buildSelfFields(session, uuid),
            ...buildSelfNightResultField(session, uuid),
        },
        progress: buildPublicProgress(session),
    }

    const voteReceiptCounts = buildPublicVoteReceiptCounts(session)
    if (voteReceiptCounts !== null) fields.publicVoteReceiptCounts = voteReceiptCounts

    // 밤 판정이 있으면 공개 결과만 (누가 죽었나)
    if (session.nightResolution) {
        const { dayIndex, victimUuid, deathReveals } = buildNightResultAppliedPayload(
            session,
            session.nightResolution.pendingEliminationTargetId,
            session.nightResolution.publicDeathReveals,
        )
        fields.nightResult = { dayIndex, victimUuid, deathReveals }
    }

    // 낮·재판 칸은 넣어도 되는 단계일 때만
    if (canIncludeVoteFields(session)) addVoteFields(session, fields)

    // 판이 끝났으면 승패 결과
    if (session.winResult) fields.winResult = buildPublicWinResult(session)

    return fields
}

// 사람 → 지금 판 스냅샷 (판 없거나 기권했으면 거절)
function getSessionSnapshotForPlayer(uuid, expectedGameId) {
    const gameId = getPlayerGameId(uuid)
    // 판에 없을 때: 그 판에서 끊겨 빠진 거면 기권으로, 아니면 참가자 아님 (스스로 나간 사람도 참가자 아님 — "끊겨 제외" 글 안 줌)
    if (!gameId) {
        const normalized = normalizeGameId(expectedGameId)
        if (normalized && isForfeitNoticeDue(normalized, uuid)) {
            return { ok: false, code: 'FORFEITED_FROM_SESSION' }
        }
        // 판 번호 없이 물었으면(새로고침한 화면) 열린 판에서 끊겨 빠진 판을 찾음 (못 가리면 화면이 까닭 글 없이 방 목록으로 감)
        if (!normalized && isForfeitedFromAnySession(uuid)) {
            return { ok: false, code: 'FORFEITED_FROM_SESSION' }
        }
        return { ok: false, code: 'NOT_A_PARTICIPANT' }
    }

    // 판 찾기, 내가 판에 있고 기권 안 했는지
    const session = getSessionById(gameId)
    if (!session) return { ok: false, code: 'SESSION_NOT_FOUND' }
    if (!session.players.has(uuid)) return { ok: false, code: 'NOT_A_PARTICIPANT' }
    if (isForfeitedFromSession(gameId, uuid)) return { ok: false, code: 'FORFEITED_FROM_SESSION' }

    // 화면이 판 id를 같이 보냈으면 지금 판이랑 같은지 (옛 판 화면 거절)
    if (expectedGameId !== undefined) {
        const normalizedExpected = normalizeGameId(expectedGameId)
        if (!normalizedExpected || normalizedExpected !== session.id) {
            return { ok: false, code: 'GAME_ID_MISMATCH' }
        }
    }

    return { ok: true, snapshot: buildSessionSnapshot(session, uuid) }
}

module.exports = {
    canIncludeVoteFields,
    buildSessionSnapshot,
    getSessionSnapshotForPlayer,
}
