'use strict';

// 채팅 기록 경로 처리 파일, 주소 칸 검사 → 채팅 기록 서비스 → 응답 (찾기 · 한 줄 지우기 · 한 방 지우기)
// chatLogs.routes.js가 붙임, 낱말만으로는 못 찾음 (방·판·사람·기간 중 하나 꼭), 지울 때 사유 꼭 (처리 이력 CHAT_LOG_DELETE에 남음)
const { createError } = require('../../utils/appError');
const chatLogs = require('../services/chatLogs/search');
const { kstDayStart } = require('../services/stats/daily');

const DAY_MS = 24 * 60 * 60 * 1000;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// 방·판 id (지금은 UUID, 표 칸 64자 안의 글자·숫자·-·_)
const ID_PATTERN = /^[0-9A-Za-z_-]{1,64}$/;
// 방 코드 (6자리 영문 대문자·숫자, 소문자로 써도 받음)
const ROOM_CODE_PATTERN = /^[0-9A-Za-z]{4,16}$/;
// 고를 수 있는 채널 (대기방 · 낮 · 죽은 사람 · 직업 채널 · 이모티콘)
const CHANNELS = Object.freeze(['ROOM', 'DAY', 'DEAD', 'JOKER', 'CITIZEN', 'DOCTOR', 'GUARD', 'WITCH_HUNTER', 'EMOJI']);
const Q_MAX = 50;
const REASON_MAX = 200;

const isKstDate = (value) => typeof value === 'string' && kstDayStart(value) !== null;

// 칸 이름 → 맞는 값인지 (빈 칸은 안 거름)
const LIST_FIELDS = Object.freeze({
    roomId: (value) => ID_PATTERN.test(value),
    roomCode: (value) => ROOM_CODE_PATTERN.test(value),
    gameId: (value) => ID_PATTERN.test(value),
    userUuid: (value) => UUID_PATTERN.test(value),
    from: isKstDate,
    to: isKstDate,
    channel: (value) => value.split(',').every((name) => CHANNELS.includes(name)),
    q: (value) => value.trim().length >= 1 && value.length <= Q_MAX,
    before: (value) => /^[1-9]\d{0,14}$/.test(value),
    limit: (value) => /^\d+$/.test(value) && Number(value) >= 1 && Number(value) <= chatLogs.MAX_LIMIT,
});
// 낱말 찾기에 꼭 있어야 할 범위 칸
const SCOPE_FIELDS = Object.freeze(['roomId', 'roomCode', 'gameId', 'userUuid', 'from', 'to']);

const invalid = (field) => {
    const error = createError('입력한 값을 다시 확인해 주세요.', 400, 'INVALID_INPUT');
    error.details = { field };
    return error;
};

// 칸 값 → 서비스 값 (채널은 겹침 없는 배열, 방 코드는 대문자, 숫자 칸은 숫자)
const normalize = (key, value) => {
    if (key === 'limit' || key === 'before') return Number(value);
    if (key === 'roomCode') return value.toUpperCase();
    if (key === 'q') return value.trim();
    return value;
};

// 모르는 칸·모양 틀림 → 400 { field }, 날짜 거꾸로·31일 넘음 → to, 낱말만 있음 → q
// 예) { gameId:'…', q:'욕' } → { gameId:'…', q:'욕' } / { q:'욕' } → 400 q
const readListQuery = (query = {}) => {
    const input = {};
    for (const [key, value] of Object.entries(query)) {
        if (!Object.hasOwn(LIST_FIELDS, key)) throw invalid(key);
        if (value === '') continue;
        if (typeof value !== 'string' || !LIST_FIELDS[key](value)) throw invalid(key);
        input[key] = normalize(key, value);
    }
    if (input.channel) {
        input.channels = [...new Set(input.channel.split(','))];
        delete input.channel;
    }
    if (input.from && input.to) {
        const span = (kstDayStart(input.to) - kstDayStart(input.from)) / DAY_MS + 1;
        if (span < 1 || span > chatLogs.MAX_DAYS) throw invalid('to');
    }
    if (input.q && !SCOPE_FIELDS.some((key) => input[key])) throw invalid('q');
    return input;
};

// 지우기 몸: { reason } 하나, 사유 꼭 (제재 사유와 같은 규칙: 앞뒤 공백 빼고 1~200자)
// 예) { reason:'  욕설  ' } → { reason:'욕설' } / 몸 없음·{ reason:'  ' } → 400 REASON_REQUIRED / 201자 → 400 INVALID_INPUT reason / { reason, extra } → 400 extra
const readDeleteBody = (rawBody) => {
    const body = rawBody ?? {};
    if (typeof body !== 'object' || Array.isArray(body)) throw invalid('body');
    const unknown = Object.keys(body).find((key) => key !== 'reason');
    if (unknown) throw invalid(unknown);
    const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
    if (!reason) {
        const error = createError('사유를 적어 주세요.', 400, 'REASON_REQUIRED');
        error.details = { field: 'reason' };
        throw error;
    }
    if (reason.length > REASON_MAX) {
        const error = createError(`사유는 ${REASON_MAX}자까지 적을 수 있어요.`, 400, 'INVALID_INPUT');
        error.details = { field: 'reason' };
        throw error;
    }
    return { reason };
};

// GET /admin-api/chat-logs → { ok, items, nextBefore, gameEnded? }
exports.listChatLogs = async (req, res) => {
    res.json({ ok: true, ...(await chatLogs.listChatLogs({ req, input: readListQuery(req.query) })) });
};

// DELETE /admin-api/chat-logs/:id { reason } → { ok, deleted } (번호 모양이 틀려도 없는 줄과 같게 404)
exports.deleteChatLog = async (req, res) => {
    const text = String(req.params.id);
    if (!/^[1-9]\d{0,14}$/.test(text)) throw chatLogs.notFound();
    const { reason } = readDeleteBody(req.body);
    res.json({ ok: true, ...(await chatLogs.deleteChatLog({ req, id: Number(text), reason })) });
};

// DELETE /admin-api/chat-logs/rooms/:roomId { reason } → { ok, deleted } (대기방 + 그 방에서 끝난 판)
exports.deleteRoomChatLogs = async (req, res) => {
    if (!ID_PATTERN.test(String(req.params.roomId))) throw chatLogs.notFound();
    const { reason } = readDeleteBody(req.body);
    res.json({ ok: true, ...(await chatLogs.deleteRoomChatLogs({ req, roomId: req.params.roomId, reason })) });
};

exports.readListQuery = readListQuery;
exports.readDeleteBody = readDeleteBody;
exports.CHANNELS = CHANNELS;
