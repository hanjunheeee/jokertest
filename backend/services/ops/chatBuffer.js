'use strict';

// 채팅 보관 파일, 판·대기방마다 채팅을 메모리에 모아 둠 (신고 증거용, DB엔 신고 때만 씀)
// 판: socket/gameSession/handlers/chat.js가 넣고 departure/end.js가 판 끝 표시 / 대기방: socket/matchmaking/room/chat.js가 넣고 room/dispose.js가 지움, 신고 접수가 꺼내 감

// 판 하나 최대 줄 수·판 수·글 길이 (메모리 상한, 넘으면 오래된 것부터 버림)
const MAX_MESSAGES_PER_GAME = 500;
const MAX_GAMES = 300;
const MAX_TEXT_LENGTH = 500;
// 대기방 하나 최대 줄 수·방 수 (판과 따로 세서 대기방 수다가 판 증거를 안 밀어냄)
const MAX_MESSAGES_PER_ROOM = 200;
const MAX_ROOMS = 1000;
// 판 끝 뒤 보관 시간, 끝 표시 못 받은 판(지움 못 받은 방)도 마지막 채팅 뒤 이만큼 지나면 버림
const KEEP_AFTER_END_MS = 10 * 60 * 1000;
const STALE_ACTIVE_MS = 3 * 60 * 60 * 1000;

// 판 id(방 id) → { messages, endedAt, lastAt } (Map은 넣은 순서 = 오래된 순서), 대기방은 끝 표시 없음
const buffers = new Map();
const roomBuffers = new Map();

// 지난 것 버리기: 끝나고 10분 지남 · 끝 표시 없이 3시간 조용함
const sweep = (store, nowMs) => {
    for (const [key, entry] of store) {
        if (entry.endedAt !== null && nowMs - entry.endedAt >= KEEP_AFTER_END_MS) store.delete(key);
        else if (entry.endedAt === null && nowMs - entry.lastAt >= STALE_ACTIVE_MS) store.delete(key);
    }
};

// 끝난 것 중 가장 먼저 넣은 id (없으면 null)
const firstEndedKey = (store) => {
    for (const [key, entry] of store) {
        if (entry.endedAt !== null) return key;
    }
    return null;
};

// 개수 상한: 끝난 것 먼저, 없으면 가장 오래된 것 버림
const enforceLimit = (store, maxKeys) => {
    while (store.size > maxKeys) {
        store.delete(firstEndedKey(store) ?? store.keys().next().value);
    }
};

// 줄 하나 붙이기 (상한 넘으면 앞줄부터 버림)
const pushLine = (store, key, line, { maxLines, maxKeys, nowMs }) => {
    sweep(store, nowMs);
    let entry = store.get(key);
    if (!entry) {
        entry = { messages: [], endedAt: null, lastAt: nowMs };
        store.set(key, entry);
        enforceLimit(store, maxKeys);
    }
    entry.lastAt = nowMs;
    entry.messages.push(line);
    if (entry.messages.length > maxLines) entry.messages.splice(0, entry.messages.length - maxLines);
};

// 보낸 시각 → ISO 글자 (이상한 값이면 지금)
const atOf = (sentAt, nowMs) => (Number.isFinite(sentAt) ? new Date(sentAt).toISOString() : new Date(nowMs).toISOString());
const stringOrNull = (value) => (typeof value === 'string' ? value : null);

// 판 채팅 한 줄 넣기 (모양 틀리면 조용히 버림, 채팅 보내기를 막지 않음)
const recordGameChatMessage = (gameId, { channel, senderUuid, nickname = null, text, sentAt }, { now = Date.now } = {}) => {
    if (typeof gameId !== 'string' || !gameId || typeof text !== 'string') return false;
    const nowMs = now();
    pushLine(buffers, gameId, {
        at: atOf(sentAt, nowMs),
        channel: stringOrNull(channel),
        senderUuid: stringOrNull(senderUuid),
        nickname: stringOrNull(nickname),
        text: text.slice(0, MAX_TEXT_LENGTH),
    }, { maxLines: MAX_MESSAGES_PER_GAME, maxKeys: MAX_GAMES, nowMs });
    return true;
};

// 판 끝 표시 (이때부터 10분 뒤 버림)
const markGameEnded = (gameId, { now = Date.now } = {}) => {
    const entry = buffers.get(gameId);
    if (entry && entry.endedAt === null) entry.endedAt = now();
};

// 보관 줄 복사본 (없거나 지났으면 빈 배열)
const copyLines = (store, key, nowMs) => {
    sweep(store, nowMs);
    const entry = store.get(key);
    return entry ? entry.messages.map((message) => ({ ...message })) : [];
};

// 판 채팅 복사본 (없거나 지났으면 빈 배열)
const getGameChatMessages = (gameId, { now = Date.now } = {}) => copyLines(buffers, gameId, now());

// 대기방 채팅 한 줄 넣기 (채널 ROOM, 신고가 줄을 집으려고 메시지 id 같이 둠), 모양 틀리면 false
// 예: ('r1', { messageId:'m1', senderUuid:'u1', nickname:'가면1', text:'안녕', sentAt }) → 줄 { at, channel:'ROOM', messageId:'m1', … }
const recordRoomChatMessage = (roomId, { messageId, senderUuid, nickname = null, text, sentAt }, { now = Date.now } = {}) => {
    if (typeof roomId !== 'string' || !roomId || typeof messageId !== 'string' || !messageId || typeof text !== 'string') return false;
    const nowMs = now();
    pushLine(roomBuffers, roomId, {
        at: atOf(sentAt, nowMs),
        channel: 'ROOM',
        messageId,
        senderUuid: stringOrNull(senderUuid),
        nickname: stringOrNull(nickname),
        text: text.slice(0, MAX_TEXT_LENGTH),
    }, { maxLines: MAX_MESSAGES_PER_ROOM, maxKeys: MAX_ROOMS, nowMs });
    return true;
};

// 대기방 채팅 복사본 (없으면 빈 배열)
const getRoomChatMessages = (roomId, { now = Date.now } = {}) => copyLines(roomBuffers, roomId, now());

// 방이 없어지면 그 방 채팅도 버림
const forgetRoomChat = (roomId) => {
    roomBuffers.delete(roomId);
};

const getBufferStats = () => ({
    games: buffers.size,
    messages: [...buffers.values()].reduce((sum, entry) => sum + entry.messages.length, 0),
});

const __resetForTests = () => {
    buffers.clear();
    roomBuffers.clear();
};

module.exports = {
    MAX_MESSAGES_PER_GAME,
    MAX_GAMES,
    MAX_TEXT_LENGTH,
    MAX_MESSAGES_PER_ROOM,
    MAX_ROOMS,
    KEEP_AFTER_END_MS,
    STALE_ACTIVE_MS,
    recordGameChatMessage,
    markGameEnded,
    getGameChatMessages,
    recordRoomChatMessage,
    getRoomChatMessages,
    forgetRoomChat,
    getBufferStats,
    __resetForTests,
};
