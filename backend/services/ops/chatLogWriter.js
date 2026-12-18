'use strict';

// 채팅 기록 쓰기 파일, 확정된 채팅 줄을 Node 메모리에 모았다가 약 1초마다 한 번에 chat_logs에 넣음 (30일 보관용)
// 판 채팅: socket/gameSession/handlers/chat.js · 이모티콘: handlers/emoji.js(채널 EMOJI) · 대기방: socket/matchmaking/room/chat.js가 enqueueChatLog로 넣음, index.js가 켜고 서버 끌 때 flushChatLogs
// - 넣기는 동기·안 던짐 (채팅 보내기를 절대 막지 않음), DB 오류는 잡아서 경고만
// - 줄 상한 넘으면 오래된 것부터 버림 (DB가 오래 죽어도 메모리가 무한히 안 자람), 갑자기 죽으면 못 넣은 1~2초분은 잃음

const FLUSH_INTERVAL_MS = 1000;
// 한 번 INSERT 줄 수 · 메모리 상한 · 같은 묶음 다시 해 보기 수 (넘으면 그 묶음 버림)
const BATCH_SIZE = 500;
const MAX_QUEUE = 20000;
const MAX_ATTEMPTS = 3;
// 버림 경고는 1분에 한 번만 (로그 도배 막기)
const WARN_EVERY_MS = 60 * 1000;

const SCOPES = new Set(['ROOM', 'GAME']);
// 칸 길이 (마이그레이션 0036과 같음)
const LIMITS = Object.freeze({ id: 64, sender: 36, nickname: 50, text: 500, roomCode: 16, phase: 24, channel: 16, serverId: 64 });

const defaultDb = () => require('../../repositories/common/db');

let queue = [];
let timer = null;
let flushing = null;
let failedTries = 0;
let dropped = 0;
let lastWarnAt = 0;
let dbOverride = null;
let nowFn = () => Date.now();
let warn = (...args) => console.warn(...args);

// 이 Node 이름 (못 읽으면 빈 값)
const serverIdOf = () => {
    try {
        const id = require('../../cluster').serverId();
        return typeof id === 'string' && id ? id.slice(0, LIMITS.serverId) : null;
    } catch {
        return null;
    }
};

const textOrNull = (value, max) => (typeof value === 'string' && value.length > 0 ? value.slice(0, max) : null);
const idOf = (value, max = LIMITS.id) => (typeof value === 'string' && value.trim().length > 0 && value.length <= max ? value : null);
const intOrNull = (value) => (Number.isInteger(value) && Math.abs(value) <= 32767 ? value : null);

// 들어온 값 → 표 한 줄 (모양 틀리면 null = 안 넣음)
// 예) { scope:'ROOM', roomId:'r1', channel:'ROOM', messageId:'m1', senderUuid:'u1', text:'안녕', sentAt:1700000000000 }
//   → { scope:'ROOM', room_id:'r1', channel:'ROOM', message_id:'m1', sender_uuid:'u1', text:'안녕', sent_at: Date, … }
const toRow = (entry) => {
    if (!entry || typeof entry !== 'object') return null;
    const scope = SCOPES.has(entry.scope) ? entry.scope : null;
    const channel = idOf(entry.channel, LIMITS.channel);
    const messageId = idOf(entry.messageId);
    const senderUuid = idOf(entry.senderUuid, LIMITS.sender);
    const text = textOrNull(entry.text, LIMITS.text);
    if (!scope || !channel || !messageId || !senderUuid || !text) return null;
    const roomId = idOf(entry.roomId);
    const gameId = idOf(entry.gameId);
    // 대기방은 방 id, 판은 판 id가 꼭 있어야 찾을 수 있음
    if (scope === 'ROOM' ? !roomId : !gameId) return null;
    return {
        scope,
        room_id: roomId,
        room_code: textOrNull(entry.roomCode, LIMITS.roomCode),
        game_id: scope === 'GAME' ? gameId : null,
        channel,
        day_index: intOrNull(entry.dayIndex),
        phase: textOrNull(entry.phase, LIMITS.phase),
        message_id: messageId,
        sender_uuid: senderUuid,
        nickname: textOrNull(entry.nickname, LIMITS.nickname),
        text,
        sent_at: new Date(Number.isFinite(entry.sentAt) ? entry.sentAt : nowFn()),
        server_id: null,
    };
};

// 버린 수 경고 (1분에 한 번, 글 내용은 안 찍음)
const warnDropped = (reason) => {
    const now = nowFn();
    if (now - lastWarnAt < WARN_EVERY_MS) return;
    lastWarnAt = now;
    warn(`[채팅 기록] 줄 버림 — ${reason}, 지금까지 버린 수 ${dropped}`);
};

// 채팅 한 줄 넣기 → 넣었으면 true (모양 틀림·속 오류면 false, 절대 안 던짐)
const enqueueChatLog = (entry) => {
    try {
        const row = toRow(entry);
        if (!row) return false;
        queue.push(row);
        if (queue.length > MAX_QUEUE) {
            const over = queue.length - MAX_QUEUE;
            queue.splice(0, over);
            dropped += over;
            warnDropped(`메모리 상한 ${MAX_QUEUE}줄 넘음`);
        }
        return true;
    } catch {
        return false;
    }
};

// 묶음 하나 넣기 (같은 메시지 id는 무시 = 두 번 넣어도 한 줄)
const insertBatch = async (db, rows) => {
    const serverId = serverIdOf();
    await db.ChatLog.bulkCreate(rows.map((row) => ({ ...row, server_id: serverId })), { ignoreDuplicates: true });
};

// 모인 줄 넣기: 묶음씩 끝까지, 실패하면 그 묶음을 앞에 되돌려 두고 멈춤 (같은 묶음 3번 실패면 버림)
// → { written, left } (안 던짐)
const drain = async () => {
    let written = 0;
    while (queue.length > 0) {
        const batch = queue.splice(0, BATCH_SIZE);
        try {
            await insertBatch(dbOverride ?? defaultDb(), batch);
            written += batch.length;
            failedTries = 0;
        } catch (error) {
            failedTries += 1;
            if (failedTries >= MAX_ATTEMPTS) {
                dropped += batch.length;
                failedTries = 0;
                lastWarnAt = 0;
                warnDropped(`DB 넣기 ${MAX_ATTEMPTS}번 실패 (${error?.name ?? 'Error'})`);
            } else {
                // 그사이 들어온 줄 앞에 되돌림 (차례 그대로), 상한 넘으면 오래된 것부터 버림
                queue = batch.concat(queue);
                if (queue.length > MAX_QUEUE) {
                    const over = queue.length - MAX_QUEUE;
                    queue.splice(0, over);
                    dropped += over;
                }
                warn(`[채팅 기록] DB 넣기 실패 — ${error?.name ?? 'Error'}, ${failedTries}번째 (다음에 다시)`);
            }
            break;
        }
    }
    return { written, left: queue.length };
};

// 지금 모인 것 넣기 (돌고 있으면 그것 끝난 뒤 한 번 더) → { written, left }, 안 던짐
const flushChatLogs = async () => {
    while (flushing) await flushing.catch(() => {});
    const mine = drain();
    flushing = mine;
    try {
        return await mine;
    } finally {
        if (flushing === mine) flushing = null;
    }
};

// 1초마다 넣기 켜기 (여러 번 불러도 하나만, 서버 끄기를 막지 않게 unref), 멈추는 함수 돌려줌
const startChatLogWriter = ({ intervalMs = FLUSH_INTERVAL_MS } = {}) => {
    if (!timer) {
        timer = setInterval(() => {
            if (flushing || queue.length === 0) return;
            void flushChatLogs();
        }, intervalMs);
        timer.unref?.();
    }
    return stopChatLogWriter;
};

const stopChatLogWriter = () => {
    clearInterval(timer);
    timer = null;
};

// 시험 도우미: 줄·수·바꿔 끼운 것 처음으로, db·시계·경고 바꿔 끼우기, 모인 줄 보기
const __resetForTests = () => {
    stopChatLogWriter();
    queue = [];
    flushing = null;
    failedTries = 0;
    dropped = 0;
    lastWarnAt = 0;
    dbOverride = null;
    nowFn = () => Date.now();
    warn = (...args) => console.warn(...args);
};
const __setDepsForTests = ({ db, now, log } = {}) => {
    if (db !== undefined) dbOverride = db;
    if (now) nowFn = now;
    if (log) warn = log;
};
const __peekForTests = () => ({ queued: queue.map((row) => ({ ...row })), dropped, failedTries, running: Boolean(timer) });

module.exports = {
    FLUSH_INTERVAL_MS,
    BATCH_SIZE,
    MAX_QUEUE,
    MAX_ATTEMPTS,
    toRow,
    enqueueChatLog,
    flushChatLogs,
    startChatLogWriter,
    stopChatLogWriter,
    __resetForTests,
    __setDepsForTests,
    __peekForTests,
};
