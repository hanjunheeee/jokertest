'use strict';

// 밤 시험(서버 흐름, 가짜 소켓·가짜 시계) — 다 죽은 직업 차례: 2~10초 무작위 뒤 "고른 척"(5초 당김 알림) → 5초 뒤 닫힘
// 밖에서 보는 사건은 산 사람이 그 시각에 고른 차례와 같음 (사용자 결정 2026-12-17 안 C, 전엔 차례 길이의 20~60% 뒤 알림 없이 닫힘)
// 목록 시험목록/A05a-밤-차례-능력.md A05-B-125~130·706~716, 돌리기: node --env-file=.env.test --test tests/flow/a05a-empty-turn.test.js
const test = require('node:test');
const assert = require('node:assert/strict');

// gameFixtures가 DB 주소를 닿지 않는 곳으로 막음 → 꼭 socket/gameSession보다 먼저
const gf = require('../audit-2026-11-09/gameFixtures');
const gs = require('../../socket/gameSession');
const desertion = require('../../services/game/desertion');

const core = gf.core;
const T = gs.__testables;

// 탈주 기록은 DB에 씀 → 아무것도 안 하는 저장소로 바꿔 끼움 (나가기 시험용)
const quietDesertionRepo = {
    findDesertionsForWarmup: async () => [],
    countDesertionsSince: async () => 0,
    insertDesertion: async () => ({ created: true, row: null }),
};

// ── 판 차리기 도우미 (이 파일 안에서만 씀) ──
let seq = 0;

// 6명 판(광대1·의사1·시민4), 첫날 victimRole 첫 사람 처형 → 첫 밤, 판 전원 가짜 소켓 + 요청 받기
// 받은 사건마다 받은 시각(가짜 시계)을 log에 모음, 밤 끝에 걸리는 낮 타이머·판 기록은 시험 끝에 정리
function setupExecuted(t, victimRole = 'DOCTOR') {
    gs.__resetStateForTests();
    gf.resetCore();
    desertion.__resetForTests();
    desertion.__setRepositoryForTests(quietDesertionRepo);
    T.__setGameResultPersistForTests(async () => ({ persisted: true }));
    T.__setRecordVoteParticipationForTests(async () => {});
    T.__setEvaluateAchievementsForTests(async () => {});
    t.after(() => {
        gs.__resetStateForTests();
        desertion.__resetForTests();
        desertion.__setRepositoryForTests(null);
        T.__setGameResultPersistForTests(null);
        T.__setRecordVoteParticipationForTests(null);
        T.__setEvaluateAchievementsForTests(null);
        gf.resetCore();
    });
    seq += 1;
    const s = gf.startGame({ id: `a05a-fet-${seq}`, n: 6 });
    const victim = gf.firstOf(s, victimRole);
    gf.toTribunal(s, victim);
    const voters = [...s.players.keys()].filter((u) => u !== victim);
    for (const voter of voters) core.submitTribunalVote(voter, s.id, s.dayIndex, 'GUILTY');
    const prepared = core.prepareTribunalVoteResolution(voters[0], s.id, s.dayIndex);
    core.commitTribunalVoteResolution(prepared.session, prepared.resolution);
    assert.equal(s.players.get(victim).alive, false, `${victimRole} 처형 안 됨 (준비 잘못)`);
    const world = gf.socketWorld(gs, s);
    const ctx = { s, world, victim, watcher: gf.firstOf(s, 'JOKER'), log: [], clock: null };
    for (const [uuid, sock] of world.sockets) {
        const emit = sock.emit;
        sock.emit = (event, payload) => {
            emit(event, payload);
            ctx.log.push({ uuid, event, payload, at: ctx.clock ? ctx.clock.now() : null });
        };
        gs.registerGameHandlers(world.io, sock, uuid);
    }
    return ctx;
}

// 차례 길이·무작위 수를 정해 밤 시작 → 광대 차례 마감까지 흘려 의사 차례가 막 열린 때로
// clock을 주면 그것을 씀 (늦은 타이머 시험이 끄기를 무시하는 시계를 넣음)
function openDoctorTurn(ctx, { turnMs, random, clock = gf.fakeClock() }) {
    ctx.clock = clock;
    T.startNightTurnSequence(ctx.world.io, ctx.s, {
        nowFn: clock.nowFn, setTimeoutFn: clock.setTimeoutFn, clearTimeoutFn: clock.clearTimeoutFn,
        turnDurationMs: turnMs, randomFn: () => random,
    });
    clock.advance(turnMs);
    const doctorStart = ctx.world.received(ctx.watcher, 'night_turn_started').find((e) => e.payload.role === 'DOCTOR');
    assert.ok(doctorStart, '의사 차례가 안 열림 (준비 잘못)');
    // 의사 차례가 지금 막 열렸는지 (마감 = 지금 + 차례 길이)
    assert.equal(doctorStart.payload.deadline, clock.now() + turnMs, '의사 차례가 지금 열린 게 아님 (준비 잘못)');
    return { clock, doctorStart, openedAt: clock.now() };
}

const doctorEnded = (ctx, uuid = ctx.watcher) => ctx.world.received(uuid, 'night_turn_ended').filter((e) => e.payload.role === 'DOCTOR').length;
const doctorSettles = (ctx, uuid = ctx.watcher) => ctx.world.received(uuid, 'phase_settle_started').filter((e) => e.payload.role === 'DOCTOR').map((e) => e.payload);

// 화면이 보내는 것처럼 요청 하나 보내고 답 받기
function send(ctx, uuid, event, payload) {
    let reply;
    ctx.world.sock(uuid).trigger(event, payload, (r) => { reply = r; });
    return reply;
}
const snapshot = (ctx, uuid) => send(ctx, uuid, 'get_session_snapshot', { gameId: ctx.s.id });

// 시계를 at 시각까지 (이미 지났으면 그대로)
const advanceTo = (clock, at) => clock.advance(Math.max(0, at - clock.now()));

// 의사 차례를 연 뒤 "고를 때"까지: 빈 차례는 무작위가 정한 때, 산 의사가 있으면 pickMs에 직접 고름 (진짜 요청 길)
function runDoctorTurn(ctx, { turnMs, random, pickMs }) {
    const opened = openDoctorTurn(ctx, { turnMs, random });
    const doctor = gf.firstOf(ctx.s, 'DOCTOR');
    advanceTo(opened.clock, opened.openedAt + pickMs);
    if (ctx.s.players.get(doctor).alive) {
        const target = gf.byRole(ctx.s, 'CITIZEN').find((u) => ctx.s.players.get(u).alive);
        assert.deepEqual(send(ctx, doctor, 'submit_night_action', { gameId: ctx.s.id, targetId: target }), { ok: true });
    }
    return opened;
}

// 한 사람이 의사 차례 안(시작~끝)에 받은 사건을 판·시각과 상관없는 모양으로 (이름·칸·값, 시각은 차례 열린 때부터)
function doctorTurnView(ctx, uuid, openedAt) {
    const mine = ctx.log.filter((e) => e.uuid === uuid && e.at !== null && e.at >= openedAt);
    const startIdx = mine.findIndex((e) => e.event === 'night_turn_started' && e.payload.role === 'DOCTOR');
    const endIdx = mine.findIndex((e) => e.event === 'night_turn_ended' && e.payload.role === 'DOCTOR');
    assert.ok(startIdx >= 0 && endIdx > startIdx, `${uuid} 의사 차례 시작·끝을 못 받음`);
    return mine.slice(startIdx, endIdx + 1).map((e) => ({
        event: e.event,
        at: e.at - openedAt,
        keys: Object.keys(e.payload).sort(),
        payload: {
            ...e.payload,
            gameId: e.payload.gameId === ctx.s.id ? '<판>' : e.payload.gameId,
            ...(Number.isFinite(e.payload.deadline) ? { deadline: e.payload.deadline - openedAt } : {}),
        },
    }));
}

// ---------- A05-B-125~129 고른 척 시각: 무작위 0 → 2초, 1 → 10초에 5초 알림, 그 5초 뒤 닫힘 (차례 길이와 상관없음) ----------
// 값: 차례 길이 · 무작위 수 · 알림 시각 · 닫힘 시각 (차례 열린 때부터)
const EMPTY_CASES = [
    ['A05-B-125', 30_000, 0, 2_000, 7_000],
    ['A05-B-126', 30_000, 1, 10_000, 15_000],
    ['A05-B-127', 60_000, 0, 2_000, 7_000],
    ['A05-B-128', 60_000, 1, 10_000, 15_000],
    ['A05-B-129', 60_000, 0.5, 6_000, 11_000],
];
for (const [no, turnMs, random, pickAt, closeAt] of EMPTY_CASES) {
    test(`${no} 6명 죽은 의사 차례 ${turnMs / 1000}초·무작위 ${random}: ${pickAt / 1000}초에 5초 알림, ${closeAt / 1000}초에 차례 끝`, (t) => {
        const ctx = setupExecuted(t);
        const { clock, openedAt } = openDoctorTurn(ctx, { turnMs, random });
        clock.advance(pickAt - 1);
        assert.deepEqual(doctorSettles(ctx), [], '알림이 너무 일찍 옴');
        clock.advance(1);
        // 판 전원(죽은 의사 포함)이 같은 알림 하나
        for (const uuid of ctx.s.players.keys()) {
            assert.deepEqual(doctorSettles(ctx, uuid), [
                { gameId: ctx.s.id, phase: 'NIGHT', dayIndex: 1, role: 'DOCTOR', deadline: openedAt + closeAt },
            ], `${uuid} 5초 알림`);
        }
        advanceTo(clock, openedAt + closeAt - 1);
        assert.equal(doctorEnded(ctx), 0, '차례가 너무 일찍 닫힘');
        clock.advance(1);
        assert.equal(doctorEnded(ctx), 1, '차례가 안 닫힘');
    });
}

test('A05-B-130 6명: 죽은 의사 차례 시작 알림도 산 직업 차례와 같은 칸(판 id·날짜·직업·마감)', (t) => {
    const ctx = setupExecuted(t);
    const { doctorStart } = openDoctorTurn(ctx, { turnMs: 30_000, random: 0 });
    const jokerStart = ctx.world.received(ctx.watcher, 'night_turn_started').find((e) => e.payload.role === 'JOKER');
    const keys = (payload) => Object.keys(payload).sort();
    assert.deepEqual(keys(doctorStart.payload), ['dayIndex', 'deadline', 'gameId', 'role']);
    assert.deepEqual(keys(doctorStart.payload), keys(jokerStart.payload));
    assert.equal(doctorStart.payload.gameId, ctx.s.id);
    assert.equal(doctorStart.payload.dayIndex, 1);
});

// ---------- A05-B-706~707 핵심: 빈 의사 차례와 "산 의사가 그 시각에 고른 차례"를 밖에서 가릴 수 없음 ----------
// 같은 6명 판 두 개: 하나는 첫날 의사 처형(빈 차례), 하나는 첫날 시민 처형(의사가 직접 고름)
// 광대·산 시민·처형된 사람이 받은 사건 이름·순서·칸·값·시각이 같아야 함
for (const [no, random, pickMs] of [[706, 0, 2_000], [707, 1, 10_000]]) {
    test(`A05-B-${no} 6명 30초: 빈 의사 차례(무작위 ${random}) = 산 의사가 ${pickMs / 1000}초에 고른 차례 (사건 이름·순서·칸·값·시각 같음)`, (t) => {
        const views = {};
        for (const victimRole of ['DOCTOR', 'CITIZEN']) {
            const ctx = setupExecuted(t, victimRole);
            const { clock, openedAt } = runDoctorTurn(ctx, { turnMs: 30_000, random, pickMs });
            clock.advance(20_000);
            assert.equal(doctorEnded(ctx), 1, `${victimRole} 처형 판: 의사 차례가 안 닫힘`);
            const citizen = gf.byRole(ctx.s, 'CITIZEN')[0];
            views[victimRole] = {
                joker: doctorTurnView(ctx, ctx.watcher, openedAt),
                citizen: doctorTurnView(ctx, citizen, openedAt),
                executed: doctorTurnView(ctx, ctx.victim, openedAt),
            };
        }
        // 고른 척 쪽이 진짜와 같은 세 사건(시작 → 5초 알림 → 끝)인지 먼저 봄 (둘 다 비어 같다고 넘어가지 않게)
        assert.deepEqual(views.DOCTOR.citizen.map((e) => [e.event, e.at]), [
            ['night_turn_started', 0], ['phase_settle_started', pickMs], ['night_turn_ended', pickMs + 5_000],
        ]);
        assert.deepEqual(views.DOCTOR, views.CITIZEN);
        // 빈 차례임을 알리는 칸·값이 없음
        assert.doesNotMatch(JSON.stringify(views.DOCTOR), /empty|fake|skip|alive/i);
    });
}

// ---------- A05-B-708 고른 척 5초 사이 새로고침: 스냅샷에 당김 표시·줄어든 마감, 진짜 고른 차례 스냅샷과 같은 모양 ----------
test('A05-B-708 6명 30초: 고른 척(2초) 뒤 2초째 시민 스냅샷 → phaseSettle·당긴 마감(남은 3초), 산 의사가 고른 판 스냅샷과 칸·값 같음', (t) => {
    const snaps = {};
    for (const victimRole of ['DOCTOR', 'CITIZEN']) {
        const ctx = setupExecuted(t, victimRole);
        const { clock, openedAt } = runDoctorTurn(ctx, { turnMs: 30_000, random: 0, pickMs: 2_000 });
        clock.advance(2_000);
        const citizen = gf.byRole(ctx.s, 'CITIZEN')[0];
        const snap = snapshot(ctx, citizen);
        assert.equal(snap.ok, true, `${victimRole} 처형 판 스냅샷 실패`);
        assert.deepEqual(snap.phaseSettle, { phase: 'NIGHT', dayIndex: 1, role: 'DOCTOR', deadline: openedAt + 7_000 });
        assert.equal(snap.nightTurnRole, 'DOCTOR');
        assert.equal(snap.nightTurnDeadline - clock.now(), 3_000);
        assert.doesNotMatch(JSON.stringify(Object.keys(snap)), /empty|fake/i, '빈 차례 표시 칸이 실림');
        snaps[victimRole] = {
            keys: Object.keys(snap).sort(),
            phaseSettle: { ...snap.phaseSettle, deadline: snap.phaseSettle.deadline - openedAt },
            nightTurnRole: snap.nightTurnRole,
            remainMs: snap.nightTurnDeadline - clock.now(),
        };
        // 스냅샷을 받아도 차례는 그대로 당긴 마감에 닫힘
        advanceTo(clock, openedAt + 7_000 - 1);
        assert.equal(doctorEnded(ctx), 0);
        clock.advance(1);
        assert.equal(doctorEnded(ctx), 1);
    }
    assert.deepEqual(snaps.DOCTOR, snaps.CITIZEN);
});

// ---------- A05-B-709~713 짧은 차례: 남은 시간 5초 이하면 당김·알림 없이 원래 마감 (빈 차례가 원래 차례보다 안 길어짐) ----------
// 값: 차례 길이 · 무작위 수 · 5초 알림 오나 · 닫힘 시각 (차례 열린 때부터)
for (const [no, turnMs, random, settles, closeAt] of [
    [709, 8_000, 1, false, 8_000],     // 고를 때(10초)가 마감 뒤 → 마감에 닫힘
    [710, 12_000, 1, false, 12_000],   // 10초에 남은 2초 → 당김 없음
    [711, 15_000, 1, false, 15_000],   // 10초에 남은 5초 → 당김 없음 (5초 이하)
    [712, 16_000, 1, true, 15_000],    // 10초에 남은 6초 → 15초로 당김
    [713, 7_000, 0, false, 7_000],     // 2초에 남은 5초 → 당김 없음
]) {
    test(`A05-B-${no} 6명 죽은 의사 차례 ${turnMs / 1000}초·무작위 ${random}: ${settles ? '5초 알림 뒤' : '알림 없이'} ${closeAt / 1000}초에 닫힘`, (t) => {
        const ctx = setupExecuted(t);
        const { clock, openedAt } = openDoctorTurn(ctx, { turnMs, random });
        advanceTo(clock, openedAt + closeAt - 1);
        assert.equal(doctorEnded(ctx), 0, '차례가 너무 일찍 닫힘');
        clock.advance(1);
        assert.equal(doctorEnded(ctx), 1, '차례가 안 닫힘');
        assert.ok(closeAt <= turnMs, '원래 차례보다 길어짐');
        assert.equal(doctorSettles(ctx).length, settles ? 1 : 0);
        assert.equal(ctx.log.filter((e) => e.event === 'phase_settle_started' && e.payload.role === 'DOCTOR').length,
            settles ? ctx.s.players.size : 0, '판 전원 알림 수');
    });
}

// ---------- A05-B-714 고른 척 5초 사이 판이 끝남 → 의사 차례 끝 방송 없음, 남은 타이머가 돌아도 조용함 ----------
test('A05-B-714 6명: 고른 척 알림 뒤 1초째 광대가 나가 판 끝 → 의사 차례 끝·다음 차례 방송 없음, 예외 없음', (t) => {
    const ctx = setupExecuted(t);
    const { clock, openedAt } = openDoctorTurn(ctx, { turnMs: 30_000, random: 0 });
    clock.advance(2_000);
    assert.equal(doctorSettles(ctx).length, 1, '고른 척 알림이 안 옴 (준비 잘못)');
    clock.advance(1_000);
    assert.deepEqual(send(ctx, ctx.watcher, 'leave_game_session', { gameId: ctx.s.id }), { ok: true });
    assert.equal(ctx.s.phase, 'ENDED', '판이 안 끝남 (준비 잘못)');
    assert.equal(T.__getNightTurnRunForTests(ctx.s.id), null, '밤 run이 남음');
    const before = ctx.log.filter((e) => e.event.startsWith('night_') || e.event === 'phase_settle_started').length;
    assert.doesNotThrow(() => clock.advance(30_000));
    const after = ctx.log.filter((e) => e.event.startsWith('night_') || e.event === 'phase_settle_started').length;
    assert.equal(after, before, '판 끝 뒤 밤 사건이 나감');
    assert.equal(doctorEnded(ctx, gf.byRole(ctx.s, 'CITIZEN')[0]), 0);
    assert.ok(clock.now() > openedAt + 7_000);
});

// ---------- A05-B-715 판 정리(방 닫힘 등)로 밤 run이 멈춘 뒤 남은 고른 척·5초 타이머가 늦게 돌아도 아무 일 없음 ----------
// 끄기를 무시하는 시계: 걸린 타이머 함수를 다 모아 두고 멈춘 뒤 직접 부름 (진짜 타이머가 끄기 전에 이미 돌기 시작한 경우)
function leakyClock() {
    const clock = gf.fakeClock();
    const fired = [];
    return {
        ...clock,
        setTimeoutFn: (fn, ms) => { fired.push(fn); return clock.setTimeoutFn(fn, ms); },
        clearTimeoutFn: () => {},
        all: () => fired.slice(),
    };
}
for (const [no, label, waitMs] of [[715, '고른 척 전(1초째)', 1_000], [716, '고른 척 5초 사이(3초째)', 3_000]]) {
    test(`A05-B-${no} 6명: ${label} 밤 run 멈춤 → 남은 타이머를 다 불러도 방송·차례 변화 없음`, (t) => {
        const ctx = setupExecuted(t);
        const clock = leakyClock();
        const { openedAt } = openDoctorTurn(ctx, { turnMs: 30_000, random: 0, clock });
        clock.advance(waitMs);
        assert.equal(ctx.s.nightTurnRole, 'DOCTOR');
        T.stopNightTurnSequence(ctx.s.id);
        const before = ctx.log.length;
        assert.doesNotThrow(() => { for (const fn of clock.all()) fn(); });
        assert.doesNotThrow(() => clock.advance(30_000));
        assert.equal(ctx.log.length, before, '멈춘 뒤 사건이 나감');
        assert.equal(Object.hasOwn(ctx.s, 'nightTurnRole'), false, '지금 차례 표시가 되살아남');
        assert.equal(Object.hasOwn(ctx.s, 'nightTurnDeadline'), false, '마감 시각이 되살아남');
        assert.equal(T.__getNightTurnRunForTests(ctx.s.id), null);
        assert.ok(clock.now() > openedAt);
    });
}

// ---------- A05-B-717 고른 척 시각 계산: 2~10초, 이상한 무작위 값은 0~1로 자름 ----------
test('A05-B-717 빈 차례 고른 척 시각: 0→2초, 0.5→6초, 1→10초, NaN·음수→2초, 1 넘음→10초', () => {
    const at = (value) => T.computeEmptyTurnDelayMs(() => value);
    assert.equal(at(0), 2_000);
    assert.equal(at(0.5), 6_000);
    assert.equal(at(0.9999), 9_999);
    assert.equal(at(1), 10_000);
    assert.equal(at(Number.NaN), 2_000);
    assert.equal(at(-1), 2_000);
    assert.equal(at(2), 10_000);
    assert.equal(at('x'), 2_000);
});
