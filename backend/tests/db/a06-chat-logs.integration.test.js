'use strict';

// 채팅 기록 표 DB 시험: 0036 올리기·대조·되돌리기, 모은 줄 진짜 넣기(같은 메시지 id 한 줄·한글·이모지·1/1000초), 30일 경계(29일 23시 남음·30일 1초 지남 지움)·5,000줄씩 나눠 지우기
// 목록 A06-B-170~175, 돌리기(저장소 쪽 잠금): AGENT_NAME=<이름> bash ../tools/시험도구/with-lock.sh testdb node --env-file=.env.test --env-file=.env.testdb --test --test-concurrency=1 tests/db/a06-chat-logs.integration.test.js
const TEST_DB_URL = process.env.F01_TEST_DATABASE_URL;
// 모델이 읽는 주소를 시험 DB로 (값 없으면 닿지 않는 곳 → 아래에서 건너뜀), 꼭 models require보다 먼저
process.env.DATABASE_URL = TEST_DB_URL || 'mysql://blocked:blocked@127.0.0.1:1/blocked_test_db';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');

const migrationRunner = require('../../db/migrationRunner');
const baseline = require('../../db/migrations/0001-legacy-baseline');
const addRefreshTokenHistory = require('../../db/migrations/0004-add-refresh-token-history');
const addSocialAuth = require('../../db/migrations/0005-add-social-auth');
const addChatLogs = require('../../db/migrations/0036-add-chat-logs');
const { MIGRATIONS } = require('../../scripts/migrate-db');
// 허락된 시험 DB 이름 2개 말고는 지우기 거부 (개발·운영 DB 보호)
const { buildManagedSchema, resetManagedSchema } = require('../helpers/isolatedTestDb');
const db = require('../../models');
const writer = require('../../services/ops/chatLogWriter');
const retention = require('../../services/ops/chatLogRetention');

const schema = buildManagedSchema({ baseline, addRefreshTokenHistory, addSocialAuth, migrationRunner });
const DAY = 24 * 60 * 60 * 1000;
const NOW = new Date('2026-12-17T03:00:00.000Z');

// 값 없으면 건너뜀 (npm test엔 시험 DB 주소가 없음)
const noDb = (t) => {
    if (TEST_DB_URL) return false;
    t.skip('F01_TEST_DATABASE_URL 없음 — 시험 DB 시험은 with-lock.sh testdb로 돌림');
    return true;
};

test.before(async () => {
    if (!TEST_DB_URL) return;
    await resetManagedSchema(db.sequelize, TEST_DB_URL, schema);
    await migrationRunner.applyMigrations({ sequelize: db.sequelize, migrations: MIGRATIONS });
});

test.after(async () => {
    writer.__resetForTests();
    await db.sequelize.close();
});

const qi = () => db.sequelize.getQueryInterface();
const line = (over = {}) => ({
    scope: 'ROOM', room_id: crypto.randomUUID(), room_code: 'ABC234', game_id: null, channel: 'ROOM', day_index: null, phase: null,
    message_id: crypto.randomUUID(), sender_uuid: crypto.randomUUID(), nickname: '가면1', text: '안녕', sent_at: NOW, server_id: null, ...over,
});

test('A06-B-170 끝까지 올리면 0036 대조 통과, 칸 14개·이름 붙은 목차 5개(메시지 id 유일)', async (t) => {
    if (noDb(t)) return;
    await addChatLogs.verify(qi(), db.Sequelize);
    const columns = Object.keys(await qi().describeTable('chat_logs'));
    assert.equal(columns.length, 14);
    const indexes = await qi().showIndex('chat_logs');
    for (const { name, unique } of addChatLogs.INDEXES.chat_logs) {
        const found = indexes.find((index) => index.name === name);
        assert.ok(found, name);
        assert.equal(found.unique === true, unique, name);
    }
});

test('A06-B-171 0036 down은 채팅 기록 표만 지우고, 다시 up하면 대조 통과', async (t) => {
    if (noDb(t)) return;
    const before = (await qi().showAllTables()).length;
    await addChatLogs.down(qi(), db.Sequelize, db.sequelize);
    const tables = await qi().showAllTables();
    assert.equal(tables.includes('chat_logs'), false);
    assert.equal(tables.length, before - 1);
    await addChatLogs.up(qi(), db.Sequelize, db.sequelize);
    await addChatLogs.verify(qi(), db.Sequelize);
});

test('A06-B-172 모은 줄 진짜 넣기: 같은 메시지 id 두 번이면 한 줄, 한글·이모지·1/1000초 그대로, 넣은 Node 칸', async (t) => {
    if (noDb(t)) return;
    writer.__resetForTests();
    t.after(() => writer.__resetForTests());
    const roomId = crypto.randomUUID();
    const messageId = crypto.randomUUID();
    const sentAt = Date.UTC(2026, 11, 17, 3, 0, 0, 123);
    const entry = { scope: 'ROOM', roomId, roomCode: 'ABC234', channel: 'ROOM', messageId, senderUuid: crypto.randomUUID(), nickname: '가면😀', text: '안녕 😀 하세요', sentAt };
    assert.equal(writer.enqueueChatLog(entry), true);
    assert.equal(writer.enqueueChatLog({ ...entry, text: '두 번째' }), true);
    assert.deepEqual(await writer.flushChatLogs(), { written: 2, left: 0 });
    writer.enqueueChatLog({ ...entry, text: '세 번째(다른 묶음)' });
    await writer.flushChatLogs();
    const rows = await db.ChatLog.findAll({ where: { room_id: roomId }, raw: true });
    assert.equal(rows.length, 1);
    assert.equal(rows[0].text, '안녕 😀 하세요');
    assert.equal(rows[0].nickname, '가면😀');
    assert.equal(new Date(rows[0].sent_at).getTime(), sentAt);
});

test('A06-B-173 30일 경계: 29일 23시간 전·30일 −1분은 남고, 30일 +1초·40일 전은 지움, 다른 방 줄은 그대로', async (t) => {
    if (noDb(t)) return;
    await db.ChatLog.destroy({ where: {} });
    const roomId = crypto.randomUUID();
    const at = (ms) => new Date(NOW.getTime() - ms);
    await db.ChatLog.bulkCreate([
        line({ room_id: roomId, text: '29일 23시간', sent_at: at(29 * DAY + 23 * 3600_000) }),
        line({ room_id: roomId, text: '30일 −1분', sent_at: at(30 * DAY - 60_000) }),
        line({ room_id: roomId, text: '30일 +1초', sent_at: at(30 * DAY + 1000) }),
        line({ room_id: roomId, text: '40일', sent_at: at(40 * DAY) }),
        line({ text: '다른 방 오늘', sent_at: NOW }),
    ]);
    const result = await retention.purgeExpiredChatLogs({ now: () => NOW, sleep: async () => {} });
    assert.equal(result.deleted, 2);
    assert.equal(result.done, true);
    const left = (await db.ChatLog.findAll({ raw: true })).map((row) => row.text).sort();
    assert.deepEqual(left, ['29일 23시간', '30일 −1분', '다른 방 오늘'].sort());
});

test('A06-B-174 오래된 12줄을 5줄씩 → 3번에 나눠 다 지움 (진짜 DELETE … LIMIT)', async (t) => {
    if (noDb(t)) return;
    await db.ChatLog.destroy({ where: {} });
    const old = new Date(NOW.getTime() - 31 * DAY);
    await db.ChatLog.bulkCreate(Array.from({ length: 12 }, (_, i) => line({ text: `옛 말 ${i}`, sent_at: new Date(old.getTime() + i) })));
    await db.ChatLog.bulkCreate([line({ text: '오늘 말', sent_at: NOW })]);
    const result = await retention.purgeExpiredChatLogs({ now: () => NOW, chunk: 5, sleep: async () => {} });
    assert.deepEqual({ deleted: result.deleted, rounds: result.rounds, done: result.done }, { deleted: 12, rounds: 3, done: true });
    assert.deepEqual((await db.ChatLog.findAll({ raw: true })).map((row) => row.text), ['오늘 말']);
});

test('A06-B-175 Redis 없는 한 대: runChatLogRetention이 잠금 없이 돌아 지운 수를 돌려줌', async (t) => {
    if (noDb(t)) return;
    await db.ChatLog.destroy({ where: {} });
    await db.ChatLog.bulkCreate([line({ sent_at: new Date(NOW.getTime() - 31 * DAY) })]);
    const result = await retention.runChatLogRetention({ now: () => NOW, sleep: async () => {} });
    assert.deepEqual(result, { ran: true, deleted: 1, done: true });
});

test('A06-B-176 시간대: 넣은 시각은 DB에 UTC 그대로, 날 SQL로 읽어도(MIN·MAX 포함) 같은 시각 (서버가 한국 시간이어도)', async (t) => {
    if (noDb(t)) return;
    writer.__resetForTests();
    t.after(() => writer.__resetForTests());
    await db.ChatLog.destroy({ where: {} });
    const roomId = crypto.randomUUID();
    const sentAt = Date.UTC(2026, 11, 17, 3, 4, 5, 678);
    writer.enqueueChatLog({ scope: 'ROOM', roomId, channel: 'ROOM', messageId: crypto.randomUUID(), senderUuid: crypto.randomUUID(), text: '시간대', sentAt });
    await writer.flushChatLogs();
    const [row] = await db.sequelize.query(
        'SELECT CAST(sent_at AS CHAR) AS text_at, sent_at, MIN(sent_at) AS first_at FROM chat_logs WHERE room_id = :roomId GROUP BY id',
        { replacements: { roomId }, type: db.Sequelize.QueryTypes.SELECT },
    );
    assert.equal(row.text_at, '2026-12-17 03:04:05.678');
    assert.equal(new Date(row.sent_at).getTime(), sentAt);
    assert.equal(new Date(row.first_at).getTime(), sentAt);
    // 30일 지우기 기준 글자도 같은 UTC (1/1000초 경계: 기준과 같은 시각은 안 지움)
    const result = await retention.purgeExpiredChatLogs({ now: () => new Date(sentAt + 30 * DAY), sleep: async () => {} });
    assert.equal(result.deleted, 0);
    const after = await retention.purgeExpiredChatLogs({ now: () => new Date(sentAt + 30 * DAY + 1), sleep: async () => {} });
    assert.equal(after.deleted, 1);
});
