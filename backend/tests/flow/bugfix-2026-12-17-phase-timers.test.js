'use strict';

// 낮·밤 타이머 버그 다시 일으키기 시험 (버그 조사 2026-12-17 낮음-8·11·12)
// 낮음-8 타이머 콜백 안 방송 내용 만들기가 던지면 감싸지 않아 밖으로 샘(프로세스 꺼짐), 낮음-11·12 낮·밤 타이머 unref 빠짐
// 돌리기: backend 폴더에서 node --test tests/flow/bugfix-2026-12-17-phase-timers.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
// gameFixtures가 DB 주소를 막음 → socket/gameSession보다 먼저
const gf = require('../audit-2026-11-09/gameFixtures');
const gs = require('../../socket/gameSession');

const T = gs.__testables;
const core = gf.core;

// 걸린 타이머를 손잡이 객체로 모으는 가짜 시계 (unref 불렸는지 봄)
function handleClock() {
    const timers = [];
    return {
        timers,
        nowFn: () => 1_000_000,
        setTimeoutFn: (fn, ms) => {
            const handle = { fn, ms, unrefed: false, cleared: false, unref() { handle.unrefed = true; } };
            timers.push(handle);
            return handle;
        },
        clearTimeoutFn: (handle) => { if (handle) handle.cleared = true; },
    };
}

function reset() {
    gs.__resetStateForTests();
    gf.resetCore();
}

// 판 하나: 5명, 첫 낮 토론까지
function dayGame(id) {
    reset();
    const session = gf.startGame({ id, n: 5 });
    gf.toDay(session);
    const world = gf.socketWorld(gs, session);
    return { session, world };
}

// 첫 낮을 전원 기권으로 넘겨 첫 밤
function nightGame(id) {
    const { session, world } = dayGame(id);
    gf.toVote(session);
    for (const p of session.players.values()) core.submitDayVote(p.uuid, session.id, null);
    const anyone = [...session.players.keys()][0];
    const prepared = core.prepareDayVoteResolution(anyone, session.id, session.dayIndex);
    assert.ok(prepared.ok, `낮 판정 준비 실패: ${prepared.code}`);
    const committed = core.commitDayVoteResolution(prepared.session, prepared.resolution);
    assert.ok(committed.ok, `낮 판정 실패: ${committed.code}`);
    assert.equal(session.phase, 'NIGHT');
    return { session, world };
}

// core 함수 하나를 잠깐 던지게 바꿈 → 되돌리는 함수
function makeThrow(name) {
    const original = core[name];
    core[name] = () => { throw new Error(`시험: ${name} 던짐`); };
    return () => { core[name] = original; };
}

test.afterEach(reset);

test('BUG-1217-L12a 낮 토론 마감 타이머 → unref 불림 (서버 종료를 안 막음)', () => {
    const { session, world } = dayGame('bf-d1');
    const clock = handleClock();
    T.startDayPhaseTimer(world.io, session, clock);
    assert.equal(clock.timers.length, 1);
    assert.equal(clock.timers[0].unrefed, true);
});

test('BUG-1217-L8a 낮 토론 마감에서 단계 바뀜 방송 내용 만들기가 던짐 → 밖으로 안 샘, 투표 단계·투표 마감 타이머는 그대로', () => {
    const { session, world } = dayGame('bf-d2');
    const clock = handleClock();
    T.startDayPhaseTimer(world.io, session, clock);
    const restore = makeThrow('buildDayPhaseChangedPayload');
    try {
        assert.doesNotThrow(() => clock.timers[0].fn());
    } finally {
        restore();
    }
    assert.equal(core.getDayPhase(session), core.DAY_PHASES.VOTE);
    assert.equal(clock.timers.length, 2, '투표 마감 타이머가 안 걸림');
    assert.equal(clock.timers[1].unrefed, true);
});

test('BUG-1217-L12b 밤 첫 차례 마감 타이머 → unref 불림', () => {
    const { session, world } = nightGame('bf-n1');
    const clock = handleClock();
    T.startNightTurnSequence(world.io, session, { ...clock, turnDurationMs: 30_000 });
    assert.ok(clock.timers.length >= 1, '밤 차례 타이머가 안 걸림');
    assert.ok(clock.timers.every((handle) => handle.unrefed), 'unref 안 된 밤 타이머가 있음');
});

test('BUG-1217-L8b 밤 차례 시작 방송 내용 만들기가 던짐 → 밖으로 안 샘, 차례 마감 타이머는 걸림', () => {
    const { session, world } = nightGame('bf-n2');
    const clock = handleClock();
    const restore = makeThrow('buildNightTurnStartedPayload');
    try {
        assert.doesNotThrow(() => T.startNightTurnSequence(world.io, session, { ...clock, turnDurationMs: 30_000 }));
    } finally {
        restore();
    }
    assert.ok(clock.timers.length >= 1, '밤 차례 마감 타이머가 안 걸림 (밤이 멈춤)');
    assert.ok(typeof session.nightTurnRole === 'string');
});

test('BUG-1217-L8c 밤 차례 끝 방송 내용 만들기가 던짐 → 마감 타이머 콜백이 밖으로 안 샘, 다음 차례로 넘어감', () => {
    const { session, world } = nightGame('bf-n3');
    const clock = handleClock();
    T.startNightTurnSequence(world.io, session, { ...clock, turnDurationMs: 30_000 });
    const firstRole = session.nightTurnRole;
    const firstTimer = clock.timers.at(-1);
    const restore = makeThrow('buildNightTurnEndedPayload');
    try {
        assert.doesNotThrow(() => firstTimer.fn());
    } finally {
        restore();
    }
    assert.notEqual(session.nightTurnRole, firstRole, '첫 차례에서 안 넘어감');
});
