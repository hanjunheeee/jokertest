'use strict';

// 엣지 판 돌리기 — 나가기·끊김: 역할 공개 중 광대 나가기(저장·지급 지금 값), 끊김 60초와 단계 마감이 같은 순간, 새 탭에 밀린 옛 소켓 요청, 끊긴 광대가 승패를 가름
// 목록 E1217-L-01~05 (2026-12-17 배포 전 엣지 시험), 돌리기: node --env-file=.env.test --test tests/flow/edge-2026-12-17-leave.test.js
const test = require('node:test');
const assert = require('node:assert/strict');

// gameFixtures가 맨 위에서 DB 주소를 막음 → 꼭 socket 쪽보다 먼저
const H = require('./a09-grace-harness');
const gf = require('../audit-2026-11-09/gameFixtures');
const gs = require('../../socket/gameSession');
const matchmaking = require('../../socket/matchmaking');
const mf = require('../helpers/matchmakingFixtures');
const gameSettings = require('../../services/ops/gameSettings');
const persistModule = require('../../services/game/record/persist');
const desertion = require('../../services/game/desertion');
const chatLogWriter = require('../../services/ops/chatLogWriter');
const { getSessionById } = require('../../game-core/queries/byId');

const T = gs.__testables;
const M = matchmaking.__testables;

// 저장·지급·신호는 판 끝 뒤 비동기 → 몇 바퀴 흘려보냄
async function settle() {
    for (let i = 0; i < 12; i += 1) await gf.flush();
}

// ── 방에서 진짜로 시작한 판 (a07 골드 시험과 같은 차림, 이 파일 안에만) ──

// 가짜 저장·장부·업적·탈주 기록을 넣고 빈 io 세상 하나
function roomWorld(t) {
    gf.resetCore();
    gs.__resetStateForTests();
    matchmaking.__resetStateForTests();
    t.mock.method(Math, 'random', () => 0);
    mf.installFakeMatchmakingDeps(matchmaking);
    const clock = gf.fakeClock();
    const fakes = { records: [], grants: [], deserted: [], evaluated: [] };
    T.__setRecordVoteParticipationForTests(async () => {});
    T.__setEvaluateAchievementsForTests(async (userId) => { fakes.evaluated.push(userId); });
    T.__setGameResultPersistForTests(async (record) => { fakes.records.push(record); });
    persistModule.__setGameGoldGrantForTests(async (g) => { fakes.grants.push(g); });
    T.__setTerminalPersistTimersForTests({ setTimeoutFn: clock.setTimeoutFn, clearTimeoutFn: clock.clearTimeoutFn });
    desertion.__setRepositoryForTests({
        findDesertionsForWarmup: async () => [],
        countDesertionsSince: async () => 0,
        insertDesertion: async (row) => { fakes.deserted.push(row); return { created: true, row }; },
    });
    const io = mf.createFakeIo([]);
    const registry = new Map();
    matchmaking.setOnlineUsersRegistry(registry);
    gs.setOnlineUsersRegistry(registry);
    gs.setEmitToUser(() => {});
    t.after(() => {
        gs.__resetStateForTests();
        matchmaking.__resetStateForTests();
        gameSettings.__setGoldRewardForTests();
        T.__setRecordVoteParticipationForTests(null);
        T.__setEvaluateAchievementsForTests(null);
        T.__setGameResultPersistForTests(null);
        persistModule.__setGameGoldGrantForTests(null);
        desertion.__setRepositoryForTests(null);
        desertion.__resetForTests();
        gf.resetCore();
    });
    return { io, registry, clock, fakes };
}

// 방 만들기 → n명 입장·준비 → 방장 시작, 역할 공개(0일째)에 멈춰 둠 (10초 타이머만 끔)
async function startAtRoleReveal(base, { n, prefix }) {
    const uuids = Array.from({ length: n }, (_, i) => `${prefix}-${i}`);
    const sockets = new Map(uuids.map((u) => [u, mf.createFakeSocket(u)]));
    for (const [u, sk] of sockets) {
        base.io.sockets.sockets.set(sk.id, sk);
        base.registry.set(u, sk.id);
    }
    const [host, ...guests] = uuids;
    const created = await mf.callAsPromise(M.handleCreateRoom, base.io, sockets.get(host), host,
        mf.validSettingsPayload({ maxPlayers: n, jokerCount: 1, accessType: 'code' }));
    assert.equal(created.ok, true, `방 만들기 실패: ${created.code}`);
    for (const g of guests) await M.handleJoinRoomByCode(base.io, sockets.get(g), g, created.room.roomCode);
    for (const u of uuids) {
        const r = await mf.callAsPromise(M.handleSetReady, base.io, sockets.get(u), u, mf.readyPayload(created.room));
        assert.equal(r.ok, true, `준비 실패: ${r.code}`);
    }
    const started = await mf.callAsPromise(M.handleStartGame, base.io, sockets.get(host), host, mf.startPayload(created.room));
    assert.equal(started.ok, true, `시작 실패: ${started.code}`);
    const s = getSessionById(started.gameId);
    T.stopRoleRevealTimer(s.id);
    assert.equal(s.phase, 'ROLE_REVEAL');
    return { s, sockets, sock: (u) => sockets.get(u) };
}

test('E1217-L-01 [지금 동작·사용자 결정 대기] 5명 방 시작 → 역할 공개 중 광대 나감 → 시민 승으로 끝, 끝까지 간 판(completed)으로 저장·남은 4명 판 골드·업적 평가, 광대는 탈주 기록', async (t) => {
    const base = roomWorld(t);
    gameSettings.__setGoldRewardForTests(1);
    const g = await startAtRoleReveal(base, { n: 5, prefix: 'e17l01' });
    const joker = gf.firstOf(g.s, 'JOKER');
    const rest = [...g.s.players.keys()].filter((u) => u !== joker);
    const reply = await gf.call(T.handleLeaveGameSession, base.io, g.sock(joker), joker, { gameId: g.s.id });
    assert.equal(reply.ok, true);
    await settle();

    // 판: 0일째(첫 낮도 안 옴)에 시민 승으로 끝
    assert.equal(g.s.phase, 'ENDED');
    assert.equal(g.s.winResult?.winner, 'CITIZEN');
    assert.equal(g.s.dayIndex, 0);

    // 전적: 한 번 저장, completed true·day_index 0·승자 시민, 남은 4명 승·광대 패(끊김)
    assert.equal(base.fakes.records.length, 1);
    const record = base.fakes.records[0];
    assert.equal(record.result.completed, true);
    assert.equal(record.result.day_index, 0);
    assert.equal(record.result.winner, 'CITIZEN');
    const won = Object.fromEntries(record.players.map((p) => [p.user_id, p.won]));
    for (const u of rest) assert.equal(won[u], true, u);
    assert.equal(won[joker], false);
    assert.equal(record.players.find((p) => p.user_id === joker).death_reason, 'DISCONNECT');
    // 통계: 5명 모두 판 수 1 (남은 4명은 생존 1)
    assert.equal(record.stats.length, 5);
    for (const row of record.stats) assert.equal(row.total_games, 1, row.user_id);

    // 판 골드: 남은 4명에게 1씩 (나간 광대 뺌)
    const grant = base.fakes.grants.find((x) => x.referenceEventId === `game-reward:${g.s.id}`);
    assert.ok(grant, '판 골드 지급 없음');
    assert.equal(grant.amount, 1);
    assert.deepEqual([...grant.userIds].sort(), [...rest].sort());

    // 업적 평가: 판 사람 전원(나간 광대 포함 여부를 그대로 적음)
    assert.deepEqual([...new Set(base.fakes.evaluated)].sort(), [...g.s.players.keys()].sort());

    // 탈주: 광대 한 줄 (산 채로 나감)
    assert.equal(base.fakes.deserted.length, 1);
    assert.equal(base.fakes.deserted[0].userId ?? base.fakes.deserted[0].user_id, joker);
});

// ── 끊김 60초·옛 소켓 (a09 끊김 시험 판 차리기) ──

// 판 끝 칸 실린 알림 수 (그 사람이 받은 것 전부)
const winEvents = (w, uuid) => (w.world.history.get(uuid) ?? []).flatMap((s) => s.received)
    .filter((e) => e.payload?.winResult);

test('E1217-L-02 5명 판 투표 90초: 투표 30초째 광대 끊김 → 끊김 60초 = 투표 마감 같은 ms (전원 시민 A 찍음) → 판 끝 한 번(시민 승), 전적 저장 한 번, 끝난 뒤 단계 알림 없음', async (t) => {
    const w = H.setup(t, { id: 'e17l02', n: 5, settings: { dayVoteTime: 90 } });
    const records = [];
    T.__setGameResultPersistForTests(async (record) => { records.push(record); return { ok: true }; });
    w.toVote();
    const joker = w.firstOf('JOKER');
    const a = w.nonJokers()[0];
    w.advance(30_000);
    assert.equal(w.session.dayPhaseDeadline - w.now(), 60_000, '투표 마감까지 60초 남아야 함');
    await w.disconnect(joker);
    // 붙어 있는 사람은 A를 찍음 (A는 기권), 끊긴 광대는 안 냄 → 다 안 차서 원래 마감에 판정
    await w.voteAll((u) => (u === a ? null : a));
    w.advance(60_000);
    await settle();
    assert.equal(w.session.phase, 'ENDED');
    assert.equal(w.session.winResult.winner, 'CITIZEN');
    assert.equal(records.length, 1, '전적은 한 번만');
    for (const u of w.nonJokers()) {
        assert.equal(winEvents(w, u).length, 1, `${u} 판 끝 알림 수`);
        const all = w.world.history.get(u).flatMap((s) => s.received);
        const after = all.slice(all.findIndex((e) => e.payload?.winResult) + 1).map((e) => e.event);
        assert.equal(after.filter((name) => ['game_phase_changed', 'day_phase_changed', 'night_turn_started', 'tribunal_started'].includes(name)).length, 0, `${u} 판 끝 뒤 단계 알림: ${after}`);
    }
    // 시간을 더 흘려도 아무 일 없음
    w.advance(300_000);
    assert.equal(records.length, 1);
});

test('E1217-L-03 6명 판 같은 계정 새 소켓이 붙은 뒤 옛 소켓으로 낮 표·낮 채팅 → 둘 다 거절, 표·채팅 기록 없음 / 밤에 옛 소켓 밤 행동도 거절', async (t) => {
    chatLogWriter.__resetForTests();
    t.after(() => chatLogWriter.__resetForTests());
    const w = H.setup(t, { id: 'e17l03', n: 6, roleCounts: { JOKER: 1, DOCTOR: 1 } });
    w.toVote();
    const doctor = w.firstOf('DOCTOR');
    const target = w.nonJokers().find((u) => u !== doctor);
    const old = w.sock(doctor);
    w.attachSocket(doctor);
    const vote = await gf.call(T.handleSubmitDayVote, w.io, old, doctor, { gameId: w.gameId, targetId: target });
    assert.equal(vote.ok, false);
    assert.equal(w.session.dayVotes.has(doctor), false, '옛 소켓 표가 적힘');
    const chat = await gf.call(T.handleSubmitGameChatMessage, w.io, old, doctor, { gameId: w.gameId, text: '옛 탭 말' });
    assert.equal(chat.ok, false);
    assert.equal(chatLogWriter.__peekForTests().queued.length, 0, '거절된 채팅이 기록됨');
    for (const u of w.ids) assert.equal(w.got(u, 'day_chat_message_received').length, 0, u);
    // 밤: 의사 차례까지 가서 옛 소켓으로 고름 → 거절, 새 소켓은 됨
    await w.toNight();
    await w.untilTurn('DOCTOR');
    const nightOld = await gf.call(T.handleSubmitNightAction, old, doctor, { gameId: w.gameId, targetId: target });
    assert.equal(nightOld.ok, false);
    assert.equal(w.session.nightActions.has(doctor), false, '옛 소켓 밤 행동이 적힘');
    const nightNew = await w.night(doctor, target);
    assert.equal(nightNew.ok, true, `새 소켓 밤 행동 거절: ${nightNew.code}`);
});

test('E1217-L-04 5명 판 광대 2(직접 구성): 광대1 끊김(60초 기다림 중) → 시민 1명 나가 2:2 → 끊긴 광대도 산 광대로 세어 광대 승, 60초 지나도 탈락·탈주 없음, 끊긴 광대 전적 승', async (t) => {
    const w = H.setup(t, { id: 'e17l04', n: 5, roleCounts: { JOKER: 2, DOCTOR: 0 } });
    const records = [];
    T.__setGameResultPersistForTests(async (record) => { records.push(record); return { ok: true }; });
    w.toDay();
    const [j1] = w.byRole('JOKER');
    const at = w.now();
    await w.disconnect(j1);
    w.advance(10_000);
    assert.equal((await w.leave(w.nonJokers()[0])).ok, true);
    await settle();
    assert.equal(w.session.phase, 'ENDED');
    assert.equal(w.session.winResult.winner, 'JOKER');
    w.advanceTo(at + 61_000);
    await settle();
    assert.equal(desertion.getDesertionBlock(j1), null, '끊긴 채 이긴 광대가 탈주로 막힘');
    assert.equal(records.length, 1);
    const row = records[0].players.find((p) => p.user_id === j1);
    assert.equal(row.won, true);
    assert.equal(row.is_alive, true);
});

test('E1217-L-05 6명 판 의사 차례 중 의사 끊김 → 20초에 다시 붙어 그 차례 안에 고름 → 받음, 고른 때부터 5초 뒤 닫힘', async (t) => {
    const w = H.setup(t, { id: 'e17l05', n: 6, roleCounts: { JOKER: 1, DOCTOR: 1 } });
    await w.toNight();
    await w.untilTurn('DOCTOR');
    const doctor = w.firstOf('DOCTOR');
    const opened = w.now();
    await w.disconnect(doctor);
    w.advance(20_000);
    const snap = await w.reconnect(doctor);
    assert.equal(snap.ok, true, `스냅샷 거절: ${snap.code}`);
    const pick = await w.night(doctor, doctor);
    assert.equal(pick.ok, true, `다시 붙은 의사 고르기 거절: ${pick.code}`);
    const pickedAt = w.now();
    w.advanceTo(pickedAt + 4_999);
    assert.equal(gf.core.getCurrentNightTurnRole(w.session), 'DOCTOR', '5초 전에 닫힘');
    w.advanceTo(pickedAt + 5_000);
    assert.notEqual(gf.core.getCurrentNightTurnRole(w.session), 'DOCTOR', '5초에 안 닫힘');
    assert.ok(pickedAt - opened < 30_000);
});
