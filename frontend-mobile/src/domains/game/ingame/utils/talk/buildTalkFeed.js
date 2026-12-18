// 카톡형 채팅방 한 줄 목록 만들기: 채팅 말·시스템 알림·이모티콘을 시각 순으로 섞음
// useTalkFeed가 씀, 순수 함수라 tests/talk에서 바로 시험

// 밤 같은 직업 채널 (남의 말 말풍선이 직업마다 다른 색, 2026-12-18 사용자 결정)
const NIGHT_ROLE_CHANNELS = new Set(["JOKER", "DOCTOR", "GUARD", "WITCH_HUNTER"])

// 줄 모양: 채널 기준 (DEAD=회색, JOKER=붉음, 의사·경비원·마녀사냥꾼=nightRole로 직업 색, 낮=밝은 말풍선)
// 예: 채널 "GUARD" → { joker: false, dead: false, nightRole: "GUARD" }
function lineLook(message, joker) {
    if (message.channel === "DEAD") return { joker: false, dead: true, nightRole: null }
    if (message.channel === "JOKER") return { joker: true, dead: false, nightRole: "JOKER" }
    if (message.channel === "DAY") return { joker: false, dead: false, nightRole: null }
    if (NIGHT_ROLE_CHANNELS.has(message.channel)) return { joker: false, dead: false, nightRole: message.channel }
    return { joker: false, dead: false, nightRole: null }
}

// 시각이 이상하면 맨 뒤로 (정렬은 같은 시각끼리 들어온 순서 유지)
function sortKey(at) {
    return Number.isFinite(at) ? at : Number.POSITIVE_INFINITY
}

// messages: 채팅 세션 목록 { id, playerId, senderName, text, sentAt, channel? } (죽은 뒤엔 낮·죽은 사람 말이 섞여 옴)
// notices: 알림 { id, at, text }, emojis: 받은 이모티콘 { id, at, playerId, itemId }
// joker: 지금 목록이 밤 조커 채팅인지 (밤엔 세션 목록이 통째로 조커 채팅으로 바뀜)
export function buildTalkFeed({ messages = [], notices = [], emojis = [], localPlayerId = null, joker = false, nameOf = () => "" }) {
    const chatLines = messages.map((message) => ({
        kind: "chat",
        id: `chat-${message.id}`,
        at: message.sentAt,
        playerId: message.playerId,
        name: message.senderName ?? "",
        text: message.text ?? "",
        mine: localPlayerId !== null && message.playerId === localPlayerId,
        ...lineLook(message, joker),
    }))

    const noticeLines = notices.map((notice) => ({
        kind: "system",
        id: `system-${notice.id}`,
        at: notice.at,
        text: notice.text,
        mine: false,
        joker: false,
    }))

    const emojiLines = emojis.map((emoji) => ({
        kind: "emoji",
        id: `emoji-${emoji.id}`,
        at: emoji.at,
        playerId: emoji.playerId,
        name: nameOf(emoji.playerId),
        itemId: emoji.itemId,
        mine: localPlayerId !== null && emoji.playerId === localPlayerId,
        joker: false,
    }))

    return [...chatLines, ...noticeLines, ...emojiLines].sort((a, b) => sortKey(a.at) - sortKey(b.at))
}

// 바로 앞 줄과 같은 사람이 이어 말하면 초상·닉네임을 한 번만 (카톡처럼 묶음)
export function startsGroup(line, previous) {
    if (line.kind === "system") return false
    if (!previous || previous.kind === "system") return true
    return previous.playerId !== line.playerId || previous.joker !== line.joker || previous.dead !== line.dead
}
