'use strict';

// 신고 접수 파일, 모양 검사 → 같은 판에 둘 다 있었는지 → 같은 판 같은 대상 중복 막기 → 신고 저장 + 채팅 증거 저장
// controllers/ops/report.js가 판 신고, socket/matchmaking/room/chat.js가 대기방 채팅 신고로 부름, 처리(OPEN → RESOLVED·DISMISSED)는 관리자 서버 몫
// 판이 다른 Node에 있으면 판 Node에 RPC로 물음 (gameLookup.js), 못 물으면 DB만·증거 없이 / 대기방은 방 Node가 받아 RPC 없음
const { createError } = require('../../utils/appError');
const { isUniqueConstraintName } = require('../../repositories/common');

const UUID_PATTERN = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;
const REPORT_REASON_CODES = Object.freeze(['ABUSE', 'SPAM', 'GRIEFING', 'CHEATING', 'NICKNAME', 'ETC']);
const MAX_MEMO = 500;
const ALLOWED_FIELDS = Object.freeze(['targetUuid', 'gameId', 'reasonCode', 'memo']);

const defaultDeps = () => ({
    db: require('../../repositories/common/db'),
    gameSessions: require('../../game-core/core/registry/state').gameSessions,
    chatBuffer: require('./chatBuffer'),
    gameLookup: require('./gameLookup'),
    now: () => new Date(),
});

// 사유 목록·메모 길이 검사 → 다듬은 메모 (빈 메모는 null), 판·대기방 신고가 같이 씀
const checkReasonAndMemo = (reasonCode, memo) => {
    if (!REPORT_REASON_CODES.includes(reasonCode)) {
        throw createError('신고 사유가 올바르지 않습니다.', 400, 'INVALID_REPORT');
    }
    if (memo !== undefined && memo !== null && (typeof memo !== 'string' || memo.length > MAX_MEMO)) {
        throw createError(`메모는 ${MAX_MEMO}자까지입니다.`, 400, 'INVALID_REPORT');
    }
    return typeof memo === 'string' && memo.trim() ? memo.trim() : null;
};

const isSamePerson = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();
const selfReport = () => createError('자기 자신은 신고할 수 없습니다.', 400, 'SELF_REPORT');

// 요청 모양 검사 (모르는 칸·uuid 모양·사유 목록·메모 길이)
const validateReport = (body, reporterId) => {
    const input = body ?? {};
    const unknown = Object.keys(input).filter((key) => !ALLOWED_FIELDS.includes(key));
    if (unknown.length > 0) throw createError('허용되지 않은 칸이 있습니다.', 400, 'INVALID_REPORT');
    const { targetUuid, gameId, reasonCode, memo } = input;
    if (typeof targetUuid !== 'string' || !UUID_PATTERN.test(targetUuid)) {
        throw createError('신고 대상이 올바르지 않습니다.', 400, 'INVALID_REPORT');
    }
    if (typeof gameId !== 'string' || !UUID_PATTERN.test(gameId)) {
        throw createError('판 id가 올바르지 않습니다.', 400, 'INVALID_REPORT');
    }
    const trimmedMemo = checkReasonAndMemo(reasonCode, memo);
    if (isSamePerson(targetUuid, reporterId)) throw selfReport();
    return { targetUuid, gameId, reasonCode, memo: trimmedMemo };
};

// 둘 다 그 판에 있었는지: 이 Node 메모리 판 → 다른 Node 진행 판(RPC) → 저장된 판 결과
const bothPlayedIn = async (gameId, reporterId, targetUuid, deps) => {
    const session = deps.gameSessions.get(gameId);
    if (session?.players instanceof Map) {
        return session.players.has(reporterId) && session.players.has(targetUuid);
    }
    const remote = deps.gameLookup ? await deps.gameLookup.remoteParticipants(gameId, [reporterId, targetUuid]) : null;
    if (remote) return remote.both === true;
    const count = await deps.db.GameResultPlayer.count({ where: { game_id: gameId, user_id: [reporterId, targetUuid] } });
    return count === 2;
};

const duplicateReport = () => createError('이미 신고한 대상입니다.', 409, 'DUPLICATE_REPORT');

// 신고 줄 저장 (같은 사람·같은 판(방)·같은 대상은 한 번) → 신고 id
const saveReportRow = async ({ reporterId, targetUuid, gameId, reasonCode, memo }, deps) => {
    const existing = await deps.db.Report.findOne({
        where: { reporter_id: reporterId, target_id: targetUuid, game_id: gameId },
    });
    if (existing) throw duplicateReport();

    let row;
    try {
        row = await deps.db.Report.create({
            reporter_id: reporterId,
            target_id: targetUuid,
            game_id: gameId,
            reason_code: reasonCode,
            memo,
            status: 'OPEN',
            created_at: deps.now(),
        });
    } catch (error) {
        // 동시 신고가 앞 검사를 같이 지나쳐도 유일 제약이 막음
        if (isUniqueConstraintName(error)) throw duplicateReport();
        throw error;
    }
    return row?.id ?? (typeof row?.get === 'function' ? row.get('id') : null);
};

// 신고 접수
const submitReport = async ({ reporterId, body }, deps = defaultDeps()) => {
    const report = validateReport(body, reporterId);
    if (!(await bothPlayedIn(report.gameId, reporterId, report.targetUuid, deps))) {
        throw createError('같이 한 판을 찾을 수 없습니다.', 404, 'GAME_NOT_FOUND');
    }
    const reportId = await saveReportRow({ reporterId, ...report }, deps);

    // 채팅 증거: 실패해도 신고는 남김 (증거 없는 신고도 관리자가 봄)
    let evidenceSaved = false;
    try {
        evidenceSaved = await saveChatEvidence({ reportId, gameId: report.gameId }, deps);
    } catch (error) {
        console.error('[신고 채팅 증거 저장 실패]', error?.name ?? 'Error');
    }
    return { reportId, evidenceSaved };
};

// 판 채팅 묶음 저장: 이 Node 버퍼 → 없으면 판 Node 버퍼(RPC) → 그래도 없으면 저장 안 함
const saveChatEvidence = async ({ reportId, gameId }, deps) => {
    let messages = deps.chatBuffer.getGameChatMessages(gameId);
    if ((!Array.isArray(messages) || messages.length === 0) && deps.gameLookup) {
        messages = await deps.gameLookup.remoteChatEvidence(gameId);
    }
    if (!Array.isArray(messages) || messages.length === 0 || reportId === null || reportId === undefined) return false;
    await deps.db.ReportChatEvidence.create({ report_id: reportId, game_id: gameId, messages, saved_at: deps.now() });
    return true;
};

// 대기방 채팅 신고: 그 방 보관 줄에서 신고한 말을 찾아 대상을 정함 (화면이 보낸 대상은 안 믿음)
// 방에 앉았는지는 부른 쪽(socket/matchmaking/room/chat.js)이 봄, reports.game_id 칸에 방 id를 넣음
// 증거 = 그 방 보관 줄 전부(원문) + 신고한 줄 reported: true
// 예: ({ reporterId:'u1', roomId:'r1', messageId:'m2', reasonCode:'ABUSE' }) → { reportId: 7, targetUuid: 'u2', evidenceSaved: true }
const submitRoomChatReport = async ({ reporterId, roomId, messageId, reasonCode, memo }, deps = defaultDeps()) => {
    if (typeof messageId !== 'string' || !UUID_PATTERN.test(messageId)) {
        throw createError('신고할 말이 올바르지 않습니다.', 400, 'INVALID_REPORT');
    }
    const trimmedMemo = checkReasonAndMemo(reasonCode, memo);
    // DB 기다리는 사이 줄이 밀려나도 증거가 안 바뀌게 먼저 복사해 둠
    const lines = deps.chatBuffer.getRoomChatMessages(roomId);
    const reported = lines.find((line) => line.messageId === messageId);
    if (!reported || typeof reported.senderUuid !== 'string') {
        throw createError('신고할 말을 찾을 수 없습니다.', 404, 'MESSAGE_NOT_FOUND');
    }
    if (isSamePerson(reported.senderUuid, reporterId)) throw selfReport();

    const reportId = await saveReportRow({
        reporterId, targetUuid: reported.senderUuid, gameId: roomId, reasonCode, memo: trimmedMemo,
    }, deps);

    // 채팅 증거: 실패해도 신고는 남김 (판 신고와 같음)
    let evidenceSaved = false;
    try {
        await deps.db.ReportChatEvidence.create({
            report_id: reportId,
            game_id: roomId,
            messages: lines.map((line) => ({ ...line, reported: line.messageId === messageId })),
            saved_at: deps.now(),
        });
        evidenceSaved = true;
    } catch (error) {
        console.error('[대기방 신고 채팅 증거 저장 실패]', error?.name ?? 'Error');
    }
    return { reportId, targetUuid: reported.senderUuid, evidenceSaved };
};

module.exports = {
    REPORT_REASON_CODES,
    MAX_MEMO,
    validateReport,
    submitReport,
    submitRoomChatReport,
};
