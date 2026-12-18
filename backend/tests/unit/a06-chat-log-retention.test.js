'use strict';

// 채팅 기록 30일 정리 시험 (가짜 DB·가짜 서버 묶음, DB 안 붙음): 30일 기준 시각, 5,000줄씩 나눠 지우기·한 번에 최대 묶음, Node 여럿이면 잠금 잡은 하나만, 실패해도 서버 안 죽음, 관리자 꺼져도 켬
// 목록 A06-B-140~148, 돌리기: node --env-file=.env.test --test tests/unit/a06-chat-log-retention.test.js
// 진짜 표에서 경계(29일 23시 남음·30일 지난 줄 지움)는 tests/db/a06-chat-logs.integration.test.js
const test = require('node:test');
const assert = require('node:assert/strict');

const retention = require('../../services/ops/chatLogRetention');

const NOW = new Date('2026-12-17T03:00:00.000Z');
const DAY = 24 * 60 * 60 * 1000;

// 가짜 DB: DELETE 부를 때마다 SQL·값 기록, 남은 줄 수에서 chunk만큼 빼고 지운 수 돌려줌
function fakeDb(remaining) {
    const calls = [];
    let left = remaining;
    return {
        calls,
        left: () => left,
        db: {
            sequelize: {
                query: async (sql, options) => {
                    calls.push({ sql, options });
                    const n = Math.min(left, options.replacements.chunk);
                    left -= n;
                    return n;
                },
            },
        },
    };
}

// 가짜 서버 묶음: shared면 잠금 키 하나 (먼저 잡은 Node만 true)
function fakeCluster({ shared, holder = null, serverId = 'node-a' }) {
    const locks = new Map(holder ? [['joker:lock:chatlog-purge', holder]] : []);
    const writes = [];
    return {
        writes,
        isShared: () => shared,
        serverId: () => serverId,
        directory: {
            keys: () => ({ lock: (name) => `joker:lock:${name}` }),
            write: async (key, value, opts) => {
                writes.push({ key, value, opts });
                if (opts.nx && locks.has(key)) return false;
                locks.set(key, value);
                return true;
            },
        },
    };
}

const noSleep = async () => {};

test('A06-B-140 기준 시각 = 지금 − 30일, SQL은 기준보다 오래된 줄만·5,000줄씩·값은 전부 바인딩', async () => {
    const fake = fakeDb(10);
    const result = await retention.purgeExpiredChatLogs({ db: fake.db, now: () => NOW, sleep: noSleep });
    assert.equal(retention.RETENTION_DAYS, 30);
    assert.equal(result.cutoff, new Date(NOW.getTime() - 30 * DAY).toISOString());
    const [call] = fake.calls;
    assert.match(call.sql, /^DELETE FROM chat_logs WHERE sent_at < :cutoff ORDER BY sent_at, id LIMIT :chunk$/);
    assert.equal(call.options.replacements.chunk, 5000);
    // 기준 시각은 UTC 글자로 (Date 그대로면 서버 시간대로 바뀌어 한국 PC에서 9시간 일찍 지움)
    assert.equal(call.options.replacements.cutoff, '2026-11-17 03:00:00.000');
    assert.deepEqual({ deleted: result.deleted, rounds: result.rounds, done: result.done }, { deleted: 10, rounds: 1, done: true });
});

test('A06-B-141 12,000줄 → 5,000·5,000·2,000 세 번, 사이 쉼 두 번', async () => {
    const fake = fakeDb(12000);
    const pauses = [];
    const result = await retention.purgeExpiredChatLogs({ db: fake.db, now: () => NOW, sleep: async (ms) => { pauses.push(ms); } });
    assert.deepEqual({ deleted: result.deleted, rounds: result.rounds, done: result.done }, { deleted: 12000, rounds: 3, done: true });
    assert.equal(pauses.length, 2);
    assert.equal(fake.left(), 0);
});

test('A06-B-142 딱 5,000줄이면 한 번 더 보고(0줄) 끝', async () => {
    const fake = fakeDb(5000);
    const result = await retention.purgeExpiredChatLogs({ db: fake.db, now: () => NOW, sleep: noSleep });
    assert.deepEqual({ deleted: result.deleted, rounds: result.rounds, done: result.done }, { deleted: 5000, rounds: 2, done: true });
});

test('A06-B-143 한 번 실행 최대 묶음 수에 걸리면 멈추고 done=false (남은 건 다음 실행)', async () => {
    const fake = fakeDb(50);
    const result = await retention.purgeExpiredChatLogs({ db: fake.db, now: () => NOW, chunk: 10, maxRounds: 3, sleep: noSleep });
    assert.deepEqual({ deleted: result.deleted, rounds: result.rounds, done: result.done }, { deleted: 30, rounds: 3, done: false });
    assert.equal(fake.left(), 20);
});

test('A06-B-144 days·chunk가 1보다 작거나 정수 아니면 던짐 (DB 안 부름)', async () => {
    const fake = fakeDb(10);
    await assert.rejects(retention.purgeExpiredChatLogs({ db: fake.db, days: 0 }), /days/);
    await assert.rejects(retention.purgeExpiredChatLogs({ db: fake.db, chunk: 1.5 }), /chunk/);
    assert.equal(fake.calls.length, 0);
});

test('A06-B-145 Node 여럿: 잠금 잡은 Node만 지우고, 남이 잡았으면 건너뜀 / Redis 안 쓰면 그냥 지움', async () => {
    const mine = fakeCluster({ shared: true });
    const fake = fakeDb(3);
    assert.deepEqual(await retention.runChatLogRetention({ cluster: mine, db: fake.db, now: () => NOW, sleep: noSleep }), { ran: true, deleted: 3, done: true });
    assert.equal(mine.writes[0].key, 'joker:lock:chatlog-purge');
    assert.equal(mine.writes[0].opts.nx, true);
    assert.equal(mine.writes[0].opts.ttlMs, retention.LOCK_MS);
    assert.ok(retention.LOCK_MS < retention.INTERVAL_MS, '다음 차례 전에 잠금 풀림');

    const other = fakeCluster({ shared: true, holder: 'node-b' });
    const untouched = fakeDb(3);
    assert.deepEqual(await retention.runChatLogRetention({ cluster: other, db: untouched.db, now: () => NOW, sleep: noSleep }), { ran: false, deleted: 0, done: false });
    assert.equal(untouched.calls.length, 0);

    const single = fakeCluster({ shared: false });
    const alone = fakeDb(2);
    assert.equal((await retention.runChatLogRetention({ cluster: single, db: alone.db, now: () => NOW, sleep: noSleep })).deleted, 2);
    assert.equal(single.writes.length, 0, '혼자면 잠금 안 씀');
});

test('A06-B-146 같은 Node에서 앞 실행이 안 끝났으면 겹쳐 돌지 않음', async () => {
    let release;
    const slow = {
        sequelize: {
            query: () => new Promise((resolve) => { release = () => resolve(0); }),
        },
    };
    const cluster = fakeCluster({ shared: false });
    const first = retention.runChatLogRetention({ cluster, db: slow, now: () => NOW, sleep: noSleep });
    await new Promise((resolve) => setImmediate(resolve));
    assert.deepEqual(await retention.runChatLogRetention({ cluster, db: slow, now: () => NOW, sleep: noSleep }), { ran: false, deleted: 0, done: false });
    release();
    assert.equal((await first).ran, true);
});

test('A06-B-147 켜기: 1분 뒤 처음·그 뒤 1시간마다, 실패해도 경고만(서버 안 죽음), 끄면 멈춤', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
    let runs = 0;
    const warnings = [];
    const stop = retention.startChatLogRetention({
        run: async () => { runs += 1; throw new Error('시험: DB 죽음 흉내'); },
        log: { warn: (...args) => warnings.push(args.join(' ')) },
    });
    t.mock.timers.tick(59_999);
    assert.equal(runs, 0);
    t.mock.timers.tick(1);
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(runs, 1);
    assert.equal(warnings.length, 1);
    assert.match(warnings[0], /30일 지난 줄 지우기 실패/);
    t.mock.timers.tick(retention.INTERVAL_MS);
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(runs, 2);
    stop();
    t.mock.timers.tick(retention.INTERVAL_MS * 3);
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(runs, 2);
});

test('A06-B-148 index.js: 채팅 기록 넣기·30일 지우기는 관리자 켜짐 조건 밖에서 켜고, 서버 끌 때 넣기를 넘김', () => {
    const source = require('node:fs').readFileSync(require('node:path').join(__dirname, '../../index.js'), 'utf8');
    const lines = source.split('\n');
    for (const name of ['startChatLogWriter()', 'startChatLogRetention()']) {
        const line = lines.find((text) => text.includes(name));
        assert.ok(line, `${name} 켜는 줄 없음`);
        assert.match(line.trim(), /^require\(/, `${name}이 조건 안에 있음: ${line.trim()}`);
        assert.equal(line.includes('isAdminEnabled'), false);
    }
    assert.ok(lines.some((text) => /flushChatLogs: \(\) => require\("\.\/services\/ops\/chatLogWriter"\)\.flushChatLogs\(\)/.test(text)), '서버 끌 때 넣기 안 넘김');
});
