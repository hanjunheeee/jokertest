'use strict';

// 엣지 판 돌리기 — 판 채팅 글 검사 경계(빈 글·공백만·150/151자·글 아닌 값·숨은 문자)와 채팅 기록 줄, 나간·탈락한 사람·낮에 직업 채팅·결과 화면 채팅이 기록에 안 들어가는지
// 목록 E1217-C-01~04 (2026-12-17 배포 전 엣지 시험), 돌리기: node --env-file=.env.test --test tests/flow/edge-2026-12-17-chat.test.js
const test = require('node:test');
const assert = require('node:assert/strict');

// gameFixtures가 맨 위에서 DB 주소를 닿지 않는 곳으로 막음 (꼭 socket/gameSession보다 먼저)
const gf = require('../audit-2026-11-09/gameFixtures');
const gs = require('../../socket/gameSession');
const chatBuffer = require('../../services/ops/chatBuffer');
const bannedWords = require('../../services/ops/bannedWords');
const chatLogWriter = require('../../services/ops/chatLogWriter');
const desertion = require('../../services/game/desertion');

const T = gs.__testables;

const queued = () => chatLogWriter.__peekForTests().queued;

// 판 차리기: 직업 고정 + 원하는 단계 + 가짜 소켓 세상, 저장·탈주 기록은 아무것도 안 하는 가짜
function table(t, { id, n = 5, phase = 'DAY', roleCounts }) {
    chatLogWriter.__resetForTests();
    gf.resetCore();
    gs.__resetStateForTests();
    T.__setGameResultPersistForTests(async () => ({ ok: true }));
    T.__setRecordVoteParticipationForTests(async () => {});
    T.__setEvaluateAchievementsForTests(async () => {});
    desertion.__setRepositoryForTests({
        findDesertionsForWarmup: async () => [],
        countDesertionsSince: async () => 0,
        insertDesertion: async () => ({ created: true, row: null }),
    });
    const session = gf.startGame({ id, n, roleCounts });
    gf.toDay(session);
    if (phase === 'NIGHT') gf.toNight(session);
    const world = gf.socketWorld(gs, session);
    t.after(() => {
        gs.__resetStateForTests();
        chatLogWriter.__resetForTests();
        chatBuffer.__resetForTests();
        bannedWords.__setWordsForTests([]);
        T.__setGameResultPersistForTests(null);
        T.__setRecordVoteParticipationForTests(null);
        T.__setEvaluateAchievementsForTests(null);
        desertion.__setRepositoryForTests(null);
        desertion.__resetForTests();
        gf.resetCore();
    });
    return { session, world };
}

const say = (world, session, uuid, text) => gf.call(T.handleSubmitGameChatMessage, world.io, world.sock(uuid), uuid, { gameId: session.id, text });
const sayRole = (world, session, uuid, text) => gf.call(T.handleSubmitJokerChatMessage, world.io, world.sock(uuid), uuid, { gameId: session.id, text });
const dayChatCount = (world, session) => [...session.players.keys()].reduce((sum, u) => sum + world.received(u, 'day_chat_message_received').length, 0);

test('E1217-C-01 6명 낮 채팅 글 검사: 빈 글·공백만·줄바꿈만·151자·숫자·null·객체·배열·글 방향 숨은 문자 → 전부 거절·받은 사람 0·기록 0 / 150자·앞뒤 공백 글은 감, 기록은 그 둘만', async (t) => {
    const { session, world } = table(t, { id: 'e17c01', n: 6 });
    const a = gf.nonJokers(session)[0];
    const rejected = ['', '   ', '\n\n', 'x'.repeat(151), 123, null, { text: '안' }, ['안'], 'abc‮def'];
    for (const [i, text] of rejected.entries()) {
        // 도배 간격(0.5초)에 안 걸리게 보낸 시각을 비움 (거절은 간격을 안 먹지만 확실히)
        session.dayChatRateLimit.clear();
        const reply = await say(world, session, a, text);
        assert.equal(reply.ok, false, `${i}번째 거절 아님: ${JSON.stringify(text)?.slice(0, 30)}`);
    }
    assert.equal(dayChatCount(world, session), 0, '거절된 글이 감');
    assert.equal(queued().length, 0, '거절된 글이 기록됨');
    session.dayChatRateLimit.clear();
    assert.equal((await say(world, session, a, 'x'.repeat(150))).ok, true, '150자 거절');
    session.dayChatRateLimit.clear();
    assert.equal((await say(world, session, a, '  가운데  ')).ok, true);
    const rows = queued();
    assert.equal(rows.length, 2);
    assert.equal(rows[0].text.length, 150);
    // [지금 동작] 받은 글·기록 글의 앞뒤 공백 처리를 그대로 적음 (대기방은 앞뒤 공백을 뺌, A06-B-156)
    const got = world.received(a, 'day_chat_message_received').at(-1).payload.text;
    assert.equal(rows[1].text, got, '받은 글과 기록 글이 다름');
});

test('E1217-C-02 6명 판: 산 채로 나간 사람이 낮 채팅 → 거절, 아무도 못 받음, 기록 0 / 나간 사람은 그 뒤 남의 낮 채팅도 못 받음', async (t) => {
    const { session, world } = table(t, { id: 'e17c02', n: 6 });
    const [a, b] = gf.nonJokers(session);
    const left = await gf.call(T.handleLeaveGameSession, world.io, world.sock(a), a, { gameId: session.id });
    assert.equal(left.ok, true);
    assert.notEqual(session.phase, 'ENDED');
    const reply = await say(world, session, a, '나 나갔는데');
    assert.equal(reply.ok, false);
    assert.equal(dayChatCount(world, session), 0);
    assert.equal(queued().length, 0, '나간 사람 글이 기록됨');
    assert.equal((await say(world, session, b, '남은 사람 말')).ok, true);
    assert.equal(world.received(a, 'day_chat_message_received').length, 0, '나간 사람이 낮 채팅을 받음');
    assert.deepEqual(queued().map((r) => r.sender_uuid), [b]);
});

test('E1217-C-03 8명 J2: 낮에 광대가 직업 채팅 → 거절·기록 0, 밤에 죽은 광대가 직업 채팅 → 거절·기록 0, 밤에 죽은 광대가 낮 채팅 길 → 죽은 사람 채널로 기록(DEAD·NIGHT)', async (t) => {
    const { session, world } = table(t, { id: 'e17c03', n: 8, roleCounts: { JOKER: 2, DOCTOR: 1 } });
    const [j1, j2] = gf.byRole(session, 'JOKER');
    assert.equal((await sayRole(world, session, j1, '낮에 광대끼리')).ok, false);
    assert.equal(queued().length, 0);
    gf.toNight(session);
    const p = session.players.get(j2);
    p.alive = false;
    p.deathReason = 'EXECUTION';
    assert.equal((await sayRole(world, session, j2, '죽은 광대 직업 채팅')).ok, false);
    assert.equal(queued().length, 0, '죽은 광대 직업 채팅이 기록됨');
    assert.equal((await say(world, session, j2, '죽은 사람 말')).ok, true);
    assert.deepEqual(queued().map((r) => [r.channel, r.phase, r.sender_uuid]), [['DEAD', 'NIGHT', j2]]);
    assert.equal(world.received(j1, 'dead_chat_message_received').length + world.received(j1, 'day_chat_message_received').length, 0, '산 광대가 죽은 사람 말을 받음');
});

test('E1217-C-04 5명 판 끝(광대 나가 시민 승) 뒤 결과 화면에서 낮 채팅·직업 채팅 → 거절, 기록 0', async (t) => {
    const { session, world } = table(t, { id: 'e17c04', n: 5 });
    const joker = gf.firstOf(session, 'JOKER');
    const a = gf.nonJokers(session)[0];
    await gf.call(T.handleLeaveGameSession, world.io, world.sock(joker), joker, { gameId: session.id });
    assert.equal(session.phase, 'ENDED');
    assert.equal((await say(world, session, a, '잘했어요')).ok, false);
    assert.equal((await sayRole(world, session, a, '직업 채팅')).ok, false);
    assert.equal(queued().length, 0);
});
