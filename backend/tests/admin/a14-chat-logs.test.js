'use strict';

// 관리자 채팅 기록 판단 시험 (가짜 DB, DB 안 붙음): 찾기 칸 검사(낱말만 안 됨·31일·채널), SQL은 값 전부 바인딩·LIKE 이스케이프·진행 중 판 숨김 조건 늘 붙음, 볼 때 VIEW_CHAT_LOG, 지우기는 보이는 줄만·CHAT_LOG_DELETE(원문 안 남김)
// 목록 A14-B-291~299, 돌리기: node --env-file=.env.test --test tests/admin/a14-chat-logs.test.js
// 진짜 표·로그인·권한까지 엮은 것은 a14-chat-logs.integration.test.js, 로그인 없음 401은 a14-all-routes-guard.test.js A14-B-290
// 모델이 DB에 안 붙게 닿지 않는 주소로 (꼭 다른 require보다 먼저)
process.env.DATABASE_URL = 'mysql://blocked:blocked@127.0.0.1:1/blocked_test_db';

const test = require('node:test');
const assert = require('node:assert/strict');

const controller = require('../../admin/controllers/chatLogs.controller');
const service = require('../../admin/services/chatLogs/search');

const NOW = new Date('2026-12-17T03:00:00.000Z');
const GAME_ID = '11111111-2222-4333-8444-555555555555';
const USER = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const req = { admin: { id: 'admin-a14' }, adminRequestMeta: { ip: '10.0.0.1', accessEmail: 'boss@example.test' } };
const direct = { run: (fn) => fn() };

test.after(async () => {
    await require('../../models').sequelize.close();
});

// 400 { field } 확인
const rejects = (query, field) => {
    assert.throws(() => controller.readListQuery(query), (error) => {
        assert.equal(error.status, 400, JSON.stringify(query));
        assert.equal(error.details?.field, field, JSON.stringify(query));
        return true;
    });
};

test('A14-B-291 찾기 칸 검사: 모르는 칸·모양 틀림·낱말만·날짜 거꾸로·31일 넘음·줄 수 51 → 400 그 칸', () => {
    rejects({ nickname: '가면1' }, 'nickname');
    rejects({ q: '욕' }, 'q');
    rejects({ q: '욕', channel: 'DAY' }, 'q');
    rejects({ userUuid: 'not-a-uuid' }, 'userUuid');
    rejects({ gameId: "x' OR 1=1 --" }, 'gameId');
    rejects({ channel: 'DAY,LOBBY' }, 'channel');
    rejects({ from: '2026-12-10', to: '2026-12-01' }, 'to');
    rejects({ from: '2026-11-01', to: '2026-12-02' }, 'to');
    rejects({ from: '2026-02-30' }, 'from');
    rejects({ gameId: GAME_ID, q: 'x'.repeat(51) }, 'q');
    rejects({ gameId: GAME_ID, q: '   ' }, 'q');
    rejects({ limit: '51' }, 'limit');
    rejects({ before: '0' }, 'before');
    rejects({ roomCode: 'AB-12' }, 'roomCode');
});

test('A14-B-292 맞는 칸: 낱말 + 범위 하나면 됨, 채널 겹침 없앰, 방 코드 대문자, 31일은 됨, 빈 칸은 무시', () => {
    assert.deepEqual(controller.readListQuery({ gameId: GAME_ID, q: ' 바보 ', channel: 'DAY,DEAD,DAY', limit: '20', before: '99' }), {
        gameId: GAME_ID, q: '바보', channels: ['DAY', 'DEAD'], limit: 20, before: 99,
    });
    assert.deepEqual(controller.readListQuery({ roomCode: 'abc234', q: '' }), { roomCode: 'ABC234' });
    // 이모티콘 채널도 고를 수 있음 (사용자 결정 2026-12-17)
    assert.deepEqual(controller.readListQuery({ gameId: GAME_ID, channel: 'EMOJI' }), { gameId: GAME_ID, channels: ['EMOJI'] });
    assert.deepEqual(controller.readListQuery({ from: '2026-11-01', to: '2026-12-01', q: '욕' }), { from: '2026-11-01', to: '2026-12-01', q: '욕' });
    assert.deepEqual(controller.readListQuery({ userUuid: USER, q: '욕' }), { userUuid: USER, q: '욕' });
    assert.deepEqual(controller.readListQuery({}), {});
});

test('A14-B-293 SQL: 진행 중 판 숨김 조건이 늘 붙고, 사람이 친 값은 SQL 글에 안 들어감(전부 :이름), LIKE 특수 글자 이스케이프', () => {
    const q = "50%_할인' OR '1'='1 !";
    const { where, values } = service.buildFilters({ userUuid: USER, q, channels: ['DAY'], before: 7 }, NOW);
    assert.match(where, /chat_logs\.scope = 'ROOM'/);
    assert.match(where, /EXISTS \(SELECT 1 FROM game_results g WHERE g\.id = chat_logs\.game_id\)/);
    assert.match(where, /chat_logs\.sent_at < :staleBefore/);
    assert.equal(where.includes('할인'), false);
    assert.equal(where.includes(USER), false);
    assert.match(where, /LIKE :q ESCAPE '!'/);
    assert.equal(values.q, "%50!%!_할인' OR '1'='1 !!%");
    assert.equal(values.userUuid, USER);
    assert.deepEqual(values.channels, ['DAY']);
    assert.equal(values.before, 7);
    // 숨김 기준 시각은 UTC 글자로 (Date 그대로면 서버 시간대로 바뀌어 한국 PC에서 진행 중 판이 보임)
    assert.equal(values.staleBefore, '2026-12-16 21:00:00.000');
    assert.equal(service.STALE_GAME_MS, 6 * 60 * 60 * 1000);
});

test('A14-B-294 기간 한쪽만: 시작만 → 시작부터 31일, 끝만 → 끝까지 31일 (한국 날짜 0시 = UTC 전날 15시)', () => {
    const onlyFrom = service.buildFilters({ from: '2026-12-01' }, NOW).values;
    assert.equal(onlyFrom.from, '2026-11-30 15:00:00');
    assert.equal(onlyFrom.to, '2026-12-31 15:00:00');
    const onlyTo = service.buildFilters({ to: '2026-12-31' }, NOW).values;
    assert.equal(onlyTo.from, '2026-11-30 15:00:00');
    assert.equal(onlyTo.to, '2026-12-31 15:00:00');
});

// 가짜 DB: SQL 보고 답 고름, 부른 것 기록
function fakeDb({ rows = [], ended = false, count = 0, auditFails = false } = {}) {
    const calls = [];
    const audits = [];
    const db = {
        sequelize: {
            query: async (sql, options = {}) => {
                calls.push({ sql, options });
                if (sql.includes('FROM game_results WHERE id = :gameId')) return ended ? [{ id: GAME_ID }] : [];
                if (sql.startsWith('DELETE')) return sql.includes('room_id') ? count : 1;
                if (sql.includes('COUNT(*)')) return [{ n: count, first_at: NOW, last_at: NOW }];
                return rows;
            },
            transaction: async (fn) => fn('tx'),
        },
        AdminAuditLog: {
            create: async (row, options) => {
                if (auditFails) throw new Error('시험: 기록 쓰기 실패 흉내');
                audits.push({ row, options });
                return { id: audits.length };
            },
        },
    };
    return { db, calls, audits };
}

const dbRow = (id, over = {}) => ({
    id: String(id), scope: 'GAME', room_id: 'room-1', room_code: 'ABC234', game_id: GAME_ID, channel: 'JOKER', day_index: 2, phase: 'NIGHT',
    sender_uuid: USER, nickname: '가면1', text: '<b>밤 말</b>', sent_at: NOW, ...over,
});

test('A14-B-295 찾기: 줄 모양·다음 커서·판 끝났는지, 볼 때마다 VIEW_CHAT_LOG 한 줄(찾기 조건·줄 수)', async () => {
    const fake = fakeDb({ rows: [dbRow(9), dbRow(8), dbRow(7)], ended: false });
    const result = await service.listChatLogs({ req, input: { gameId: GAME_ID, q: '밤', limit: 2 } }, { db: fake.db, queue: direct, now: () => NOW });
    assert.deepEqual(result.items[0], {
        id: 9, scope: 'GAME', roomId: 'room-1', roomCode: 'ABC234', gameId: GAME_ID, channel: 'JOKER', dayIndex: 2, phase: 'NIGHT',
        sender: { uuid: USER, nickname: '가면1' }, text: '<b>밤 말</b>', sentAt: NOW.toISOString(),
    });
    assert.equal(result.items.length, 2);
    assert.equal(result.nextBefore, 8);
    assert.equal(result.gameEnded, false);
    assert.equal(fake.calls[0].options.replacements.take, 3);
    assert.match(fake.calls[0].sql, /ORDER BY chat_logs\.id DESC LIMIT :take/);
    assert.equal(fake.audits.length, 1);
    const { row } = fake.audits[0];
    assert.equal(row.action, 'VIEW_CHAT_LOG');
    assert.equal(row.admin_id, 'admin-a14');
    assert.equal(row.target_type, 'chat_logs');
    assert.equal(row.target_id, GAME_ID);
    assert.deepEqual(row.after_value, { filters: { gameId: GAME_ID, q: '밤' }, count: 2 });
    assert.equal(row.ip, '10.0.0.1');
});

test('A14-B-296 기록 남기기가 터지면 찾은 줄을 안 돌려줌 (안 남은 보기 없음)', async () => {
    const fake = fakeDb({ rows: [dbRow(1)], auditFails: true });
    await assert.rejects(service.listChatLogs({ req, input: { userUuid: USER } }, { db: fake.db, queue: direct, now: () => NOW }), /기록 쓰기 실패/);
});

test('A14-B-297 한 줄 지우기: 없거나 안 보이는 줄 → 404·지우기·기록 없음 / 있으면 지우고 CHAT_LOG_DELETE (원문 대신 글 길이, 사유)', async () => {
    const missing = fakeDb({ rows: [] });
    await assert.rejects(service.deleteChatLog({ req, id: 5 }, { db: missing.db, now: () => NOW }), (error) => error.status === 404 && error.code === 'CHAT_LOG_NOT_FOUND');
    assert.equal(missing.calls.some((call) => call.sql.startsWith('DELETE')), false);
    assert.equal(missing.audits.length, 0);
    assert.match(missing.calls[0].sql, /EXISTS \(SELECT 1 FROM game_results/, '진행 중 판 줄은 못 지움');

    const fake = fakeDb({ rows: [dbRow(5, { text: '전화번호 010-0000-0000' })] });
    assert.deepEqual(await service.deleteChatLog({ req, id: 5, reason: '개인정보' }, { db: fake.db, now: () => NOW }), { deleted: 1 });
    const del = fake.calls.find((call) => call.sql.startsWith('DELETE'));
    assert.equal(del.sql, 'DELETE FROM chat_logs WHERE id = :id');
    assert.deepEqual(del.options.replacements, { id: 5 });
    assert.equal(del.options.transaction, 'tx');
    const { row, options } = fake.audits[0];
    assert.equal(options.transaction, 'tx', '지우기와 같은 트랜잭션');
    assert.equal(row.action, 'CHAT_LOG_DELETE');
    assert.equal(row.target_type, 'chat_log');
    assert.equal(row.target_id, '5');
    assert.equal(row.reason, '개인정보');
    assert.equal(JSON.stringify(row).includes('010-0000-0000'), false, '지운 원문이 기록에 남음');
    assert.equal(row.before_value.textLength, '전화번호 010-0000-0000'.length);
});

test('A14-B-298 한 방 지우기: 보이는 줄 0 → 404 / 있으면 그 방(대기방 + 끝난 판) 보이는 줄만 지우고 CHAT_LOG_DELETE (줄 수·처음·마지막 시각)', async () => {
    const empty = fakeDb({ count: 0 });
    await assert.rejects(service.deleteRoomChatLogs({ req, roomId: 'room-1' }, { db: empty.db, now: () => NOW }), (error) => error.status === 404);
    assert.equal(empty.audits.length, 0);

    const fake = fakeDb({ count: 12 });
    assert.deepEqual(await service.deleteRoomChatLogs({ req, roomId: 'room-1' }, { db: fake.db, now: () => NOW }), { deleted: 12 });
    const del = fake.calls.find((call) => call.sql.startsWith('DELETE'));
    assert.match(del.sql, /chat_logs\.room_id = :roomId/);
    assert.match(del.sql, /EXISTS \(SELECT 1 FROM game_results/);
    assert.equal(del.options.replacements.roomId, 'room-1');
    const { row } = fake.audits[0];
    assert.equal(row.target_type, 'chat_room');
    assert.equal(row.target_id, 'room-1');
    assert.deepEqual(row.before_value, { count: 12, firstAt: NOW.toISOString(), lastAt: NOW.toISOString() });
    assert.deepEqual(row.after_value, { deleted: 12 });
});

test('A14-B-299 지우기 몸·번호: 사유 꼭(앞뒤 공백 빼고 1~200자, 제재 사유와 같은 규칙), 사유 빔·없음 → 400 REASON_REQUIRED, 번호·방 id 모양 틀리면 서비스 안 부르고 404', async (t) => {
    const reasonRequired = (error) => error.status === 400 && error.code === 'REASON_REQUIRED' && error.details?.field === 'reason';
    for (const body of [undefined, null, {}, { reason: '' }, { reason: '   ' }, { reason: 5 }]) {
        assert.throws(() => controller.readDeleteBody(body), reasonRequired, JSON.stringify(body));
    }
    assert.deepEqual(controller.readDeleteBody({ reason: ' 개인정보 ' }), { reason: '개인정보' });
    assert.deepEqual(controller.readDeleteBody({ reason: 'x'.repeat(200) }), { reason: 'x'.repeat(200) });
    assert.deepEqual(controller.readDeleteBody({ reason: ` ${'x'.repeat(200)} ` }), { reason: 'x'.repeat(200) }, '길이는 공백 뺀 뒤로 셈');
    assert.throws(() => controller.readDeleteBody({ reason: 'x'.repeat(201) }), (error) => error.status === 400 && error.code === 'INVALID_INPUT' && error.details?.field === 'reason');
    assert.throws(() => controller.readDeleteBody({ ids: [1, 2] }), (error) => error.details?.field === 'ids');
    assert.throws(() => controller.readDeleteBody([]), (error) => error.details?.field === 'body');
    const one = t.mock.method(service, 'deleteChatLog', async () => ({ deleted: 1 }));
    const room = t.mock.method(service, 'deleteRoomChatLogs', async () => ({ deleted: 1 }));
    const res = { json: () => assert.fail('응답하면 안 됨') };
    for (const id of ['abc', '0', '1.5', '1e3']) {
        await assert.rejects(controller.deleteChatLog({ params: { id }, body: {} }, res), (error) => error.status === 404, id);
    }
    await assert.rejects(controller.deleteRoomChatLogs({ params: { roomId: 'room 1;--' }, body: {} }, res), (error) => error.status === 404);
    // 모양 맞는 번호·방 id라도 사유 없으면 서비스 안 부르고 400
    await assert.rejects(controller.deleteChatLog({ params: { id: '5' }, body: {} }, res), reasonRequired);
    await assert.rejects(controller.deleteRoomChatLogs({ params: { roomId: 'room-1' }, body: { reason: ' ' } }, res), reasonRequired);
    assert.equal(one.mock.callCount(), 0);
    assert.equal(room.mock.callCount(), 0);
});
