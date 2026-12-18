'use strict';

// 채팅 기록 서비스 파일, 채팅 찾기(방·판·사람·한국 날짜·채널·낱말, 커서 50줄) + 한 줄·한 방 지우기, 볼 때·지울 때 처리 이력 남김
// chatLogs.controller.js가 부름, 표는 chat_logs (30일 지나면 services/ops/chatLogRetention이 지움)
// 진행 중인 판의 채팅·이모티콘은 안 보여 줌 (판 결과 줄이 생긴 판만), 대기방 채팅은 바로 보임, 지우기 사유는 컨트롤러가 꼭 받음
const { QueryTypes } = require('sequelize');
const { createError } = require('../../../utils/appError');
const queryQueue = require('../core/queryQueue');
const audit = require('../core/audit');
const { AUDIT_ACTIONS } = require('../core/auditActions');
const { kstDayStart, toSqlUtc } = require('../stats/daily');

const defaultDb = () => require('../../../repositories/common/db');

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_LIMIT = 50;
// 기간은 최대 31일 (한쪽만 주면 그쪽부터 31일)
const MAX_DAYS = 31;
// 판 결과 줄이 끝내 안 생긴 판(서버가 죽은 판)은 마지막 채팅 뒤 이만큼 지나면 보여 줌 (판이 이렇게 오래 갈 수 없음)
const STALE_GAME_MS = 6 * 60 * 60 * 1000;

const notFound = () => createError('그 채팅 기록을 찾지 못했어요. 이미 지웠거나 진행 중인 판일 수 있어요.', 404, 'CHAT_LOG_NOT_FOUND');

const toIso = (value) => (value ? new Date(value).toISOString() : null);

// 관리자에게 보여도 되는 줄 조건 (대기방 · 끝난 판 · 오래된 판), 지우기도 같은 조건
const VISIBLE_SQL = `(chat_logs.scope = 'ROOM'
    OR chat_logs.sent_at < :staleBefore
    OR EXISTS (SELECT 1 FROM game_results g WHERE g.id = chat_logs.game_id))`;
// 시각은 UTC 글자로 넣음 (Date를 그대로 넣으면 날 SQL 값 바꿀 때 서버 컴퓨터 시간대로 바뀜, 한국 PC면 9시간 밀림), 1/1000초까지
// 예) 2026-12-17T03:00:00.123Z → '2026-12-17 03:00:00.123'
const toUtcSqlText = (date) => new Date(date).toISOString().slice(0, 23).replace('T', ' ');
const visibleValues = (now) => ({ staleBefore: toUtcSqlText(now.getTime() - STALE_GAME_MS) });

// LIKE 특수 글자(! % _) 앞에 ! 붙임 → ESCAPE '!' (예: '50%_할인' → '50!%!_할인')
const escapeLike = (text) => text.replace(/[!%_]/g, '!$&');

const select = (db, sql, replacements, options = {}) => db.sequelize.query(queryQueue.withTimeoutHint(sql), {
    replacements,
    type: QueryTypes.SELECT,
    ...options,
});

// 목록 한 줄 (DB 칸 → 약속 이름), 글은 그대로 (화면이 글자로만 보여 줌)
const toItem = (row) => ({
    id: Number(row.id),
    scope: row.scope,
    roomId: row.room_id ?? null,
    roomCode: row.room_code ?? null,
    gameId: row.game_id ?? null,
    channel: row.channel,
    dayIndex: row.day_index === null || row.day_index === undefined ? null : Number(row.day_index),
    phase: row.phase ?? null,
    sender: { uuid: row.sender_uuid, nickname: row.nickname ?? null },
    text: row.text,
    sentAt: toIso(row.sent_at),
});

// 한국 날짜 from·to → [시작, 끝) 밀리초, 한쪽만이면 그쪽부터 31일, 31일 넘음·거꾸로 → 컨트롤러가 미리 거름
const periodOf = ({ from, to }) => {
    if (!from && !to) return null;
    const start = from ? kstDayStart(from) : kstDayStart(to) - (MAX_DAYS - 1) * DAY_MS;
    const end = to ? kstDayStart(to) + DAY_MS : kstDayStart(from) + MAX_DAYS * DAY_MS;
    return { start, end };
};

// 찾기 조건 → WHERE 조각들 + 값
const buildFilters = ({ roomId, roomCode, gameId, userUuid, from, to, channels, q, before }, now) => {
    const where = [VISIBLE_SQL];
    const values = visibleValues(now);
    if (roomId) { where.push('chat_logs.room_id = :roomId'); values.roomId = roomId; }
    if (roomCode) { where.push('chat_logs.room_code = :roomCode'); values.roomCode = roomCode; }
    if (gameId) { where.push('chat_logs.game_id = :gameId'); values.gameId = gameId; }
    if (userUuid) { where.push('chat_logs.sender_uuid = :userUuid'); values.userUuid = userUuid; }
    const period = periodOf({ from, to });
    if (period) {
        where.push('chat_logs.sent_at >= :from AND chat_logs.sent_at < :to');
        values.from = toSqlUtc(period.start);
        values.to = toSqlUtc(period.end);
    }
    if (channels?.length) { where.push('chat_logs.channel IN (:channels)'); values.channels = channels; }
    if (q) { where.push("chat_logs.text LIKE :q ESCAPE '!'"); values.q = `%${escapeLike(q)}%`; }
    if (before) { where.push('chat_logs.id < :before'); values.before = before; }
    return { where: `WHERE ${where.join(' AND ')}`, values };
};

// 처리 이력에 남길 찾기 조건 (빈 칸 뺌, 커서·줄 수 뺌)
const filtersForAudit = (input) => Object.fromEntries(Object.entries(input)
    .filter(([key, value]) => !['before', 'limit'].includes(key) && value !== undefined && value !== null && value !== '')
    .map(([key, value]) => [key, value]));

// 찾기 → { items, nextBefore, gameEnded? } (늦게 넣은 줄부터, nextBefore = 마지막 줄 id · 끝이면 null)
// 판 id로 찾으면 gameEnded (false면 진행 중이라 아직 안 보임) 같이, 볼 때마다 VIEW_CHAT_LOG 한 줄
const listChatLogs = async ({ req, input = {} }, { db = defaultDb(), queue = queryQueue, now = () => new Date() } = {}) => (
    queue.run(async () => {
        const limit = input.limit ?? MAX_LIMIT;
        const filters = buildFilters(input, now());
        const rows = await select(db, `SELECT chat_logs.id, chat_logs.scope, chat_logs.room_id, chat_logs.room_code, chat_logs.game_id,
                chat_logs.channel, chat_logs.day_index, chat_logs.phase, chat_logs.sender_uuid, chat_logs.nickname, chat_logs.text, chat_logs.sent_at
            FROM chat_logs ${filters.where}
            ORDER BY chat_logs.id DESC LIMIT :take`, { ...filters.values, take: limit + 1 });
        const items = rows.slice(0, limit).map(toItem);
        const result = { items, nextBefore: rows.length > limit ? items[items.length - 1].id : null };
        if (input.gameId) {
            const [ended] = await select(db, 'SELECT id FROM game_results WHERE id = :gameId', { gameId: input.gameId });
            result.gameEnded = Boolean(ended);
        }
        await audit.record({
            req,
            action: AUDIT_ACTIONS.VIEW_CHAT_LOG,
            targetType: 'chat_logs',
            targetId: input.gameId ?? input.roomId ?? input.roomCode ?? input.userUuid ?? null,
            after: { filters: filtersForAudit(input), count: items.length },
        }, { db });
        return result;
    })
);

// 지운 내용 요약 (처리 이력용, 글 원문은 안 남김 — 지운 뜻이 없어지지 않게)
const summaryOf = (row) => ({
    scope: row.scope, roomId: row.room_id ?? null, gameId: row.game_id ?? null, channel: row.channel,
    senderUuid: row.sender_uuid, sentAt: toIso(row.sent_at), textLength: typeof row.text === 'string' ? row.text.length : 0,
});

// 한 줄 지우기 → { deleted:1 }, 없거나 안 보이는 줄이면 404, CHAT_LOG_DELETE 한 줄 (같은 트랜잭션)
const deleteChatLog = async ({ req, id, reason }, { db = defaultDb(), now = () => new Date() } = {}) => db.sequelize.transaction(async (transaction) => {
    const [row] = await select(db, `SELECT chat_logs.id, chat_logs.scope, chat_logs.room_id, chat_logs.game_id, chat_logs.channel,
            chat_logs.sender_uuid, chat_logs.text, chat_logs.sent_at
        FROM chat_logs WHERE chat_logs.id = :id AND ${VISIBLE_SQL} FOR UPDATE`, { id, ...visibleValues(now()) }, { transaction });
    if (!row) throw notFound();
    await db.sequelize.query('DELETE FROM chat_logs WHERE id = :id', { replacements: { id }, type: QueryTypes.BULKDELETE, transaction });
    await audit.record({
        req, action: AUDIT_ACTIONS.CHAT_LOG_DELETE, targetType: 'chat_log', targetId: id, before: summaryOf(row), after: { deleted: 1 }, reason,
    }, { transaction, db });
    return { deleted: 1 };
});

// 한 방 기록 지우기 (대기방 + 그 방에서 끝난 판) → { deleted }, 보이는 줄이 없으면 404, CHAT_LOG_DELETE 한 줄
const deleteRoomChatLogs = async ({ req, roomId, reason }, { db = defaultDb(), now = () => new Date() } = {}) => db.sequelize.transaction(async (transaction) => {
    const values = { roomId, ...visibleValues(now()) };
    const [summary] = await select(db, `SELECT COUNT(*) AS n, MIN(chat_logs.sent_at) AS first_at, MAX(chat_logs.sent_at) AS last_at
        FROM chat_logs WHERE chat_logs.room_id = :roomId AND ${VISIBLE_SQL}`, values, { transaction });
    const count = Number(summary?.n ?? 0);
    if (count === 0) throw notFound();
    const deleted = await db.sequelize.query(`DELETE FROM chat_logs WHERE chat_logs.room_id = :roomId AND ${VISIBLE_SQL}`, {
        replacements: values, type: QueryTypes.BULKDELETE, transaction,
    });
    await audit.record({
        req,
        action: AUDIT_ACTIONS.CHAT_LOG_DELETE,
        targetType: 'chat_room',
        targetId: roomId,
        before: { count, firstAt: toIso(summary.first_at), lastAt: toIso(summary.last_at) },
        after: { deleted: Number(deleted) || 0 },
        reason,
    }, { transaction, db });
    return { deleted: Number(deleted) || 0 };
});

module.exports = {
    MAX_LIMIT, MAX_DAYS, STALE_GAME_MS,
    escapeLike, buildFilters, periodOf, toItem, toUtcSqlText,
    listChatLogs, deleteChatLog, deleteRoomChatLogs, notFound,
};
