// 채팅 규칙 파일
// 글 검사·채널·받는 사람 정하기, 채팅 보내기·socket 채팅 방송이 사용
const { GAME_ROLES } = require('../core/rules/roles')
const { CHAT_MAX_LENGTH, BAD_CHARS, CHAT_CHANNELS, RATE_FIELD } = require('./constants')
const { isParticipatingInSession } = require('../queries/participation')

// 줄바꿈 맞추고 앞뒤 공백 자름, 빈 글·긴 글 거절
function sanitizeChatText(rawText) {
    // 글자가 아닌 값은 거절
    if (typeof rawText !== 'string') return { ok: false, code: 'INVALID_CHARACTERS' }
    // 줄바꿈 \r\n·\r을 \n 하나로 맞춤
    const normalized = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n')
    // 안 보이는 문자 있으면 고쳐 주지 않고 거절
    if (BAD_CHARS.test(normalized)) {
        return { ok: false, code: 'INVALID_CHARACTERS' }
    }
    // 공백 자른 뒤 1~150자인지 (지도 13-③)
    const trimmed = normalized.trim()
    if (trimmed.length === 0) return { ok: false, code: 'EMPTY_MESSAGE' }
    if (trimmed.length > CHAT_MAX_LENGTH) return { ok: false, code: 'MESSAGE_TOO_LONG' }
    return { ok: true, text: trimmed }
}

// 시계 값이 못 쓰는 숫자인지 (0 이상 정수만 씀, 시험에서 시계 바꿔 끼울 때 대비)
// 채팅 prepare/commit이 보낸 시각·지금 시각 볼 때 사용
function isInvalidClockValue(value) {
    return !Number.isFinite(value) || !Number.isInteger(value) || value < 0
}

// 채널에 맞는 속도 제한 기록 꺼냄
function getChatRateLimitMap(session, channel) {
    // 모르는 채널이면 undefined (부른 쪽이 거절)
    const field = RATE_FIELD[channel]
    return field ? session[field] : undefined
}

// 죽은 사람끼리 채팅 여는 단계 (낮·밤 상관없음, 사용자 결정 2026-11-09)
const DEAD_CHAT_PHASES = new Set(['DAY', 'TRIBUNAL', 'NIGHT'])

// 죽은 사람(판 참여 중)은 언제나 죽은 사람 채널, 산 사람은 낮·재판 때만 낮 채널
function resolveGameChatChannel(session, actor) {
    // 채널은 보낸 값 말고 서버가 생사·단계로 정함 (지도 13-④), 죽은 사람은 낮 채널에 못 씀
    if (actor.alive !== true) {
        // 나가서 빠졌거나 기권한 사람은 판 밖이라 못 씀
        if (!isParticipatingInSession(session, actor.uuid)) return { ok: false, code: 'NOT_ELIGIBLE' }
        if (!DEAD_CHAT_PHASES.has(session.phase)) return { ok: false, code: 'INVALID_PHASE' }
        return { ok: true, channel: CHAT_CHANNELS.DEAD }
    }
    if (session.phase !== 'DAY' && session.phase !== 'TRIBUNAL') return { ok: false, code: 'INVALID_PHASE' }
    return { ok: true, channel: CHAT_CHANNELS.DAY }
}

// 밤 같은 직업 채팅 여는 직업 (시민끼리 포함)
const NIGHT_CHAT_ROLES = new Set([
    GAME_ROLES.JOKER,
    GAME_ROLES.DOCTOR,
    GAME_ROLES.GUARD,
    GAME_ROLES.WITCH_HUNTER,
])

// 밤 같은 직업 채팅을 여는 직업인지 (예: 'DOCTOR' → true, 'CITIZEN' → false)
function isNightChatRole(role) {
    return NIGHT_CHAT_ROLES.has(role)
}

// 받는 사람: 낮은 전원, 죽은 사람 채널은 죽은 사람만, 역할 채널은 같은 역할 산 사람, 광대 채널은 산 광대 + 죽은 사람 전원(읽기)
function getChatRecipientUuids(session, channel) {
    const uuids = []
    // 밤 채팅 여는 직업 채널인지 (시민 채널은 여기서 걸러짐)
    const roleChannel = isNightChatRole(channel)
    for (const player of session.players.values()) {
        // 낮 채널: 판에 있는 사람 전부 (죽은 사람은 읽기만)
        if (channel === CHAT_CHANNELS.DAY) {
            uuids.push(player.uuid)
        } else if (channel === CHAT_CHANNELS.DEAD) {
            // 죽은 사람 채널: 죽은 사람만 (산 사람은 못 봄), 나간 사람은 소켓 쪽 자격에서 빠짐
            if (player.alive !== true) uuids.push(player.uuid)
        } else if (channel === CHAT_CHANNELS.JOKER) {
            if (player.role === CHAT_CHANNELS.JOKER && player.alive === true) uuids.push(player.uuid)
            else if (player.alive !== true) uuids.push(player.uuid)
        } else if (roleChannel && player.role === channel && player.alive === true) {
            uuids.push(player.uuid)
        }
    }
    return uuids
}

module.exports = {
    sanitizeChatText,
    isInvalidClockValue,
    getChatRateLimitMap,
    resolveGameChatChannel,
    getChatRecipientUuids,
    isNightChatRole,
}