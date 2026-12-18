'use strict';

// 채팅 기록 쓰기 시험 (가짜 DB, DB 안 붙음): 줄 모양 바꾸기·틀린 줄 무시·500줄씩 묶어 넣기·상한 넘으면 오래된 것 버림·DB 오류 삼키고 다시 해 보기·1초 시계·서버 끌 때 넣기 차례
// 목록 A06-B-120~131, 돌리기: node --env-file=.env.test --test tests/unit/a06-chat-log-writer.test.js
const test = require('node:test');
const assert = require('node:assert/strict');

const writer = require('../../services/ops/chatLogWriter');
const { createShutdown } = require('../../utils/processLifecycle');

const NOW = Date.UTC(2026, 11, 17, 3, 0, 0);

// 가짜 DB: bulkCreate 부를 때마다 묶음·옵션 기록, fail 수만큼 앞에서부터 던짐
function fakeDb({ fail = 0 } = {}) {
    const calls = [];
    let left = fail;
    const db = {
        ChatLog: {
            bulkCreate: async (rows, options) => {
                if (left > 0) {
                    left -= 1;
                    const error = new Error('시험: DB 넣기 실패 흉내');
                    error.name = 'SequelizeConnectionError';
                    throw error;
                }
                calls.push({ rows, options });
                return rows;
            },
        },
    };
    return { db, calls, written: () => calls.flatMap((call) => call.rows) };
}

// 시험마다 처음 상태 + 가짜 DB·시계·경고 모으기
function setup(t, dbOptions) {
    writer.__resetForTests();
    const fake = fakeDb(dbOptions);
    const warnings = [];
    let now = NOW;
    writer.__setDepsForTests({ db: fake.db, now: () => now, log: (line) => warnings.push(line) });
    t.after(() => writer.__resetForTests());
    return { ...fake, warnings, advance: (ms) => { now += ms; } };
}

const roomLine = (i, over = {}) => ({
    scope: 'ROOM', roomId: 'room-1', roomCode: 'ABC234', channel: 'ROOM', messageId: `m-${i}`,
    senderUuid: 'u-1', nickname: '가면1', text: `말 ${i}`, sentAt: NOW - 1000 + i, ...over,
});

test('A06-B-120 대기방 줄 하나 → 표 칸으로 바꿔 모아 두고, 넣기 한 번에 ignoreDuplicates로 들어감·줄 빔', async (t) => {
    const s = setup(t);
    assert.equal(writer.enqueueChatLog(roomLine(1)), true);
    const [queued] = writer.__peekForTests().queued;
    assert.deepEqual({ ...queued, sent_at: queued.sent_at.toISOString() }, {
        scope: 'ROOM', room_id: 'room-1', room_code: 'ABC234', game_id: null, channel: 'ROOM', day_index: null, phase: null,
        message_id: 'm-1', sender_uuid: 'u-1', nickname: '가면1', text: '말 1', sent_at: new Date(NOW - 999).toISOString(), server_id: null,
    });
    const result = await writer.flushChatLogs();
    assert.deepEqual(result, { written: 1, left: 0 });
    assert.equal(s.calls.length, 1);
    assert.deepEqual(s.calls[0].options, { ignoreDuplicates: true });
    assert.ok(Object.hasOwn(s.calls[0].rows[0], 'server_id'), '넣는 Node 칸');
    assert.equal(writer.__peekForTests().queued.length, 0);
});

test('A06-B-121 판 줄: 판 id·방 id·몇 일째·단계 그대로, 대기방 아닌데 판 id 없으면 안 넣음', (t) => {
    setup(t);
    assert.equal(writer.enqueueChatLog({
        scope: 'GAME', gameId: 'g-1', roomId: 'room-1', channel: 'JOKER', dayIndex: 2, phase: 'NIGHT',
        messageId: 'm-9', senderUuid: 'u-2', nickname: null, text: '밤 말', sentAt: NOW,
    }), true);
    assert.equal(writer.enqueueChatLog({ scope: 'GAME', roomId: 'room-1', channel: 'DAY', messageId: 'm-10', senderUuid: 'u-2', text: '판 id 없음' }), false);
    const [row] = writer.__peekForTests().queued;
    assert.equal(row.game_id, 'g-1');
    assert.equal(row.room_id, 'room-1');
    assert.equal(row.day_index, 2);
    assert.equal(row.phase, 'NIGHT');
    assert.equal(writer.__peekForTests().queued.length, 1);
});

// 틀린 모양 (값 9): 넣지 않고 false, 던지지 않음
const BAD_LINES = [
    ['모양 없음', null],
    ['글자 덩어리', '말'],
    ['모르는 범위', roomLine(1, { scope: 'LOBBY' })],
    ['채널 없음', roomLine(1, { channel: '' })],
    ['메시지 id 없음', roomLine(1, { messageId: '   ' })],
    ['보낸 사람 36자 넘음', roomLine(1, { senderUuid: 'x'.repeat(37) })],
    ['빈 글', roomLine(1, { text: '' })],
    ['대기방인데 방 id 없음', roomLine(1, { roomId: null })],
    ['읽으면 던지는 값', Object.defineProperty({}, 'scope', { get() { throw new Error('시험: 읽기 실패'); }, enumerable: true })],
];
test('A06-B-122 틀린 줄 9가지 → 안 넣고 false, 던지지 않음', (t) => {
    setup(t);
    for (const [label, line] of BAD_LINES) {
        assert.doesNotThrow(() => writer.enqueueChatLog(line), label);
        assert.equal(writer.enqueueChatLog(line), false, label);
    }
    assert.equal(writer.__peekForTests().queued.length, 0);
});

test('A06-B-123 글 500자·닉네임 50자 넘으면 자름, 이상한 보낸 시각은 지금 시각', (t) => {
    setup(t);
    writer.enqueueChatLog(roomLine(1, { text: '가'.repeat(600), nickname: '나'.repeat(60), sentAt: Number.NaN }));
    const [row] = writer.__peekForTests().queued;
    assert.equal(row.text.length, 500);
    assert.equal(row.nickname.length, 50);
    assert.equal(row.sent_at.getTime(), NOW);
});

test('A06-B-124 1,200줄 → 500·500·200 세 번에 나눠 넣고 차례 그대로', async (t) => {
    const s = setup(t);
    for (let i = 0; i < 1200; i += 1) writer.enqueueChatLog(roomLine(i));
    assert.deepEqual(await writer.flushChatLogs(), { written: 1200, left: 0 });
    assert.deepEqual(s.calls.map((call) => call.rows.length), [500, 500, 200]);
    assert.deepEqual(s.written().map((row) => row.message_id), Array.from({ length: 1200 }, (_, i) => `m-${i}`));
});

test('A06-B-125 상한 넘으면 오래된 것부터 버리고 버린 수를 셈, 경고는 1분에 한 번 (글 내용 안 찍음)', (t) => {
    const s = setup(t);
    for (let i = 0; i < writer.MAX_QUEUE + 5; i += 1) writer.enqueueChatLog(roomLine(i, { text: `비밀 ${i}` }));
    let peek = writer.__peekForTests();
    assert.equal(peek.queued.length, writer.MAX_QUEUE);
    assert.equal(peek.dropped, 5);
    assert.equal(peek.queued[0].message_id, 'm-5', '가장 오래된 5줄 버림');
    writer.enqueueChatLog(roomLine(99999));
    assert.equal(s.warnings.length, 1, '1분 안 두 번째 넘침은 경고 안 함');
    s.advance(61_000);
    writer.enqueueChatLog(roomLine(100000));
    peek = writer.__peekForTests();
    assert.equal(peek.dropped, 7);
    assert.equal(s.warnings.length, 2);
    assert.equal(s.warnings.some((line) => line.includes('비밀')), false);
});

test('A06-B-126 DB 넣기가 터져도 던지지 않고 줄은 남김(그사이 새 줄 뒤로) → 다음 넣기에 차례대로 다 들어감', async (t) => {
    const s = setup(t, { fail: 1 });
    writer.enqueueChatLog(roomLine(1));
    writer.enqueueChatLog(roomLine(2));
    const first = await writer.flushChatLogs();
    assert.deepEqual(first, { written: 0, left: 2 });
    assert.equal(s.warnings.length, 1);
    assert.match(s.warnings[0], /SequelizeConnectionError/);
    writer.enqueueChatLog(roomLine(3));
    assert.deepEqual(await writer.flushChatLogs(), { written: 3, left: 0 });
    assert.deepEqual(s.written().map((row) => row.message_id), ['m-1', 'm-2', 'm-3']);
});

test('A06-B-127 같은 묶음이 3번 실패하면 그 묶음만 버리고 다음 줄은 계속 들어감', async (t) => {
    const s = setup(t, { fail: writer.MAX_ATTEMPTS });
    writer.enqueueChatLog(roomLine(1));
    for (let i = 0; i < writer.MAX_ATTEMPTS; i += 1) await writer.flushChatLogs();
    assert.equal(writer.__peekForTests().dropped, 1);
    assert.equal(writer.__peekForTests().queued.length, 0);
    writer.enqueueChatLog(roomLine(2));
    await writer.flushChatLogs();
    assert.deepEqual(s.written().map((row) => row.message_id), ['m-2']);
});

test('A06-B-128 DB 모델이 없어 넣기가 던져도 넣기 함수는 안 던지고 줄은 남김', async (t) => {
    setup(t);
    writer.__setDepsForTests({ db: { ChatLog: null } });
    writer.enqueueChatLog(roomLine(1));
    const result = await writer.flushChatLogs();
    assert.deepEqual(result, { written: 0, left: 1 });
});

test('A06-B-129 켜면 1초마다 넣음 (두 번 켜도 시계 하나), 끄면 멈춤', async (t) => {
    const s = setup(t);
    t.mock.timers.enable({ apis: ['setInterval'] });
    writer.startChatLogWriter();
    writer.startChatLogWriter();
    writer.enqueueChatLog(roomLine(1));
    t.mock.timers.tick(999);
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(s.calls.length, 0, '1초 전엔 안 넣음');
    t.mock.timers.tick(1);
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(s.calls.length, 1);
    writer.stopChatLogWriter();
    writer.enqueueChatLog(roomLine(2));
    t.mock.timers.tick(5000);
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(s.calls.length, 1, '끈 뒤엔 안 넣음');
    assert.equal(writer.__peekForTests().running, false);
});

test('A06-B-130 넣기를 동시에 두 번 불러도 같은 줄이 두 번 안 들어감', async (t) => {
    const s = setup(t);
    for (let i = 0; i < 700; i += 1) writer.enqueueChatLog(roomLine(i));
    await Promise.all([writer.flushChatLogs(), writer.flushChatLogs()]);
    const ids = s.written().map((row) => row.message_id);
    assert.equal(ids.length, 700);
    assert.equal(new Set(ids).size, 700);
});

test('A06-B-131 서버 끌 때: 소켓 닫은 뒤·Redis·DB 닫기 전에 채팅 기록 넣기, 그게 터져도 DB 닫기는 함', async () => {
    const order = [];
    const io = { emit: () => {}, close: (done) => { order.push('소켓 닫기'); done(); } };
    const log = { warn: () => {}, error: (line) => order.push(line.includes('채팅 기록') ? '채팅 기록 실패 기록' : line) };
    const exits = [];
    const shutdown = createShutdown({
        io,
        log,
        graceMs: 0,
        exit: (code) => exits.push(code),
        flushChatLogs: async () => { order.push('채팅 기록 넣기'); throw new Error('시험: 넣기 실패'); },
        closeCluster: async () => { order.push('Redis 닫기'); },
        closeDb: async () => { order.push('DB 닫기'); },
    });
    await shutdown('시험', 0);
    assert.deepEqual(order, ['소켓 닫기', '채팅 기록 넣기', '채팅 기록 실패 기록', 'Redis 닫기', 'DB 닫기']);
    assert.deepEqual(exits, [0]);
});
