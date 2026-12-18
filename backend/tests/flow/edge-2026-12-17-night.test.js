'use strict';

// 엣지 판 돌리기 — 밤 차례: 빈 차례(고른 척) 여럿이 한 밤에 연달아, 마감 1ms 전·마감 때 고르기, 한 밤 내내 아무도 안 고름, 같은 직업 둘 중 하나 처형
// 목록 E1217-N-01~05 (2026-12-17 배포 전 엣지 시험), 돌리기: node --env-file=.env.test --test tests/flow/edge-2026-12-17-night.test.js
// 판 차리기는 a09 끊김 시험 것 (Math.random 0 → 빈 차례 고른 척은 열린 뒤 2초, 그 5초 뒤 닫힘)
const test = require('node:test');
const assert = require('node:assert/strict');

const H = require('./a09-grace-harness');

const { core } = H;
const turnRole = (w) => core.getCurrentNightTurnRole(w.session);
const settlesOf = (w, watcher, role) => w.got(watcher, 'phase_settle_started').filter((p) => p.phase === 'NIGHT' && p.role === role).length;

// 지금 열린 차례가 빈 차례인지 시각으로 확인: 열린 뒤 1.999초 알림 없음 → 2초 알림 → 6.999초 아직 → 7초 닫힘
function expectEmptyTurn(w, watcher, role) {
    assert.equal(turnRole(w), role, `${role} 차례가 아님`);
    assert.equal(w.aliveOf(role).length, 0, `${role} 산 사람이 있음`);
    const before = settlesOf(w, watcher, role);
    w.advance(1_999);
    assert.equal(settlesOf(w, watcher, role), before, `${role} 2초 전에 고른 척`);
    w.advance(1);
    assert.equal(settlesOf(w, watcher, role), before + 1, `${role} 2초에 고른 척 없음`);
    w.advance(4_999);
    assert.equal(turnRole(w), role, `${role} 7초 전에 닫힘`);
    w.advance(1);
    assert.notEqual(turnRole(w), role, `${role} 7초에 안 닫힘`);
}

test('E1217-N-01 10명 직접 J1D2G2W2 → 낮에 의사·경비원·마녀사냥꾼 6명 나감 → 첫 밤 빈 차례 의사·경비원 연달아, 둘째 밤 의사·경비원·마녀사냥꾼 셋 연달아 → 차례마다 2초 고른 척·7초 닫힘, 희생자 대로 낮', async (t) => {
    const w = H.setup(t, { id: 'e17n01', n: 10, roleCounts: { JOKER: 1, DOCTOR: 2, GUARD: 2, WITCH_HUNTER: 2 } });
    w.toDay();
    for (const role of ['DOCTOR', 'GUARD', 'WITCH_HUNTER']) {
        for (const u of w.byRole(role)) assert.equal((await w.leave(u)).ok, true);
    }
    assert.notEqual(w.session.phase, 'ENDED', '광대 1 : 시민 3이면 판 계속');
    const joker = w.firstOf('JOKER');
    const watcher = w.byRole('CITIZEN')[0];
    const [v1, v2] = w.byRole('CITIZEN').slice(1);

    // 첫 밤: 광대가 v1 고름(5초 뒤 닫힘) → 의사·경비원 빈 차례 (마녀사냥꾼은 첫 밤 없음)
    await w.toNight();
    assert.equal(turnRole(w), 'JOKER');
    assert.equal((await w.night(joker, v1)).ok, true);
    w.advance(5_000);
    expectEmptyTurn(w, watcher, 'DOCTOR');
    expectEmptyTurn(w, watcher, 'GUARD');
    assert.equal(w.session.phase, 'DAY', '첫 밤 뒤 낮이 안 옴');
    assert.equal(w.isAlive(v1), false);

    // 둘째 밤: 광대 v2 → 빈 차례 셋
    await w.toNight();
    assert.equal((await w.night(joker, v2)).ok, true);
    w.advance(5_000);
    expectEmptyTurn(w, watcher, 'DOCTOR');
    expectEmptyTurn(w, watcher, 'GUARD');
    expectEmptyTurn(w, watcher, 'WITCH_HUNTER');
    // 광대 1 : 시민 1 → 광대 승
    assert.equal(w.session.phase, 'ENDED');
    assert.equal(w.session.winResult.winner, 'JOKER');
});

test('E1217-N-02 6명 J1D1 밤 30초: 의사가 마감 1ms 전에 고름 → 받음, 당김 알림 없이 원래 마감에 닫힘, 보호 먹힘 / 다음 밤 마감 시각에 고르면 거절', async (t) => {
    const w = H.setup(t, { id: 'e17n02', n: 6, roleCounts: { JOKER: 1, DOCTOR: 1 } });
    const joker = w.firstOf('JOKER');
    const doctor = w.firstOf('DOCTOR');
    const watcher = w.byRole('CITIZEN')[0];
    const target = w.byRole('CITIZEN')[1];
    await w.toNight();
    assert.equal((await w.night(joker, target)).ok, true);
    await w.untilTurn('DOCTOR');
    const deadline = w.session.nightTurnDeadline;
    w.advanceTo(deadline - 1);
    assert.equal(turnRole(w), 'DOCTOR');
    const settlesBefore = settlesOf(w, watcher, 'DOCTOR');
    assert.equal((await w.night(doctor, target)).ok, true, '마감 1ms 전 고르기 거절');
    assert.equal(settlesOf(w, watcher, 'DOCTOR'), settlesBefore, '남은 1ms인데 5초 당김 알림');
    w.advance(1);
    assert.notEqual(turnRole(w), 'DOCTOR', '원래 마감에 안 닫힘');
    w.advanceUntil(() => w.session.phase === 'DAY', { step: 500, label: '다음 낮' });
    assert.equal(w.isAlive(target), true, '마감 직전 보호가 안 먹힘');

    // 다음 밤: 의사 차례 마감 시각에 고르기 → 차례 닫힌 뒤라 거절, 적히지 않음
    await w.toNight();
    assert.equal((await w.night(joker, target)).ok, true);
    await w.untilTurn('DOCTOR');
    w.advanceTo(w.session.nightTurnDeadline);
    const late = await w.night(doctor, target);
    assert.equal(late.ok, false, '마감 뒤 고르기가 받아짐');
    // 마감 때 안 고른 사람은 건너뛰기로 채워짐 → 대상이 적히면 안 됨
    const filled = w.session.nightActions?.get?.(doctor);
    assert.notEqual(filled?.targetId ?? filled?.targetUuid ?? filled ?? null, target, `마감 뒤 고른 대상이 적힘: ${JSON.stringify(filled)}`);
});

test('E1217-N-03 10명 추천 J2D2G2W2 둘째 밤 아무도 안 고름 → 차례 넷 모두 30초 마감에 닫힘(5초 알림 0), 희생자 없음, 개인 결과 0, 3일째 낮', async (t) => {
    const w = H.setup(t, { id: 'e17n03', n: 10, roleCounts: { JOKER: 2, DOCTOR: 2, GUARD: 2, WITCH_HUNTER: 2 } });
    w.toDay();
    await w.quickDay();
    assert.equal(w.session.dayIndex, 2);
    await w.toNight();
    const watcher = w.byRole('CITIZEN')[0];
    const aliveBefore = w.alive().length;
    const settlesBefore = Object.fromEntries(['JOKER', 'DOCTOR', 'GUARD', 'WITCH_HUNTER'].map((r) => [r, settlesOf(w, watcher, r)]));
    for (const role of ['JOKER', 'DOCTOR', 'GUARD', 'WITCH_HUNTER']) {
        assert.equal(turnRole(w), role, `${role} 차례 안 열림`);
        const opened = w.now();
        assert.equal(w.session.nightTurnDeadline - opened, 30_000);
        w.advance(29_999);
        assert.equal(turnRole(w), role, `${role} 마감 전에 닫힘`);
        w.advance(1);
        assert.equal(settlesOf(w, watcher, role), settlesBefore[role], `${role} 5초 알림이 옴`);
    }
    assert.equal(w.session.phase, 'DAY');
    assert.equal(w.session.dayIndex, 3);
    assert.equal(w.alive().length, aliveBefore, '아무도 안 골랐는데 죽음');
    for (const u of w.ids) assert.equal(w.got(u, 'night_action_result').filter((p) => p.dayIndex === 2).length, 0, `${u} 개인 결과 받음`);
});

test('E1217-N-04 8명 직접 J1D2: 첫날 의사1 처형 → 밤 의사 차례: 죽은 의사1이 보내면 거절, 산 의사2가 3초에 광대 대상 지킴 → 고른 때부터 5초 닫힘·대상 삶', async (t) => {
    const w = H.setup(t, { id: 'e17n04', n: 8, roleCounts: { JOKER: 1, DOCTOR: 2 } });
    const [d1, d2] = w.byRole('DOCTOR');
    const joker = w.firstOf('JOKER');
    const target = w.byRole('CITIZEN')[0];
    await w.toTribunal(d1);
    await w.castAll('GUILTY');
    w.advanceUntil(() => w.session.phase === 'NIGHT', { label: '밤' });
    assert.equal(w.isAlive(d1), false, '의사1 처형 안 됨 (준비 잘못)');
    assert.equal((await w.night(joker, target)).ok, true);
    await w.untilTurn('DOCTOR');
    const dead = await w.night(d1, target);
    assert.equal(dead.ok, false, '죽은 의사 행동이 받아짐');
    w.advance(3_000);
    assert.equal((await w.night(d2, target)).ok, true);
    const pickedAt = w.now();
    w.advanceTo(pickedAt + 4_999);
    assert.equal(turnRole(w), 'DOCTOR');
    w.advance(1);
    assert.notEqual(turnRole(w), 'DOCTOR', '산 의사만 고르면 5초 뒤 닫혀야 함');
    w.advanceUntil(() => w.session.phase === 'DAY', { step: 500, label: '다음 낮' });
    assert.equal(w.isAlive(target), true);
});

test('E1217-N-05 6명 J1D1: 의사 차례에 의사가 같은 대상 두 번·다른 대상으로 바꿈·광대가 끼어 보냄 → 바꾼 마지막 대상이 쓰임, 광대 거절, 5초 알림 한 번', async (t) => {
    const w = H.setup(t, { id: 'e17n05', n: 6, roleCounts: { JOKER: 1, DOCTOR: 1 } });
    const joker = w.firstOf('JOKER');
    const doctor = w.firstOf('DOCTOR');
    const [a, b] = w.byRole('CITIZEN');
    const watcher = w.byRole('CITIZEN')[2];
    await w.toNight();
    assert.equal((await w.night(joker, b)).ok, true);
    await w.untilTurn('DOCTOR');
    assert.equal((await w.night(doctor, a)).ok, true);
    assert.equal((await w.night(doctor, a)).ok, true);
    w.advance(1_000);
    assert.equal((await w.night(doctor, b)).ok, true);
    const intrude = await w.night(joker, doctor);
    assert.equal(intrude.ok, false, '의사 차례에 광대 행동이 받아짐');
    assert.equal(settlesOf(w, watcher, 'DOCTOR'), 1);
    w.advanceUntil(() => w.session.phase === 'DAY', { step: 500, label: '다음 낮' });
    assert.equal(w.isAlive(b), true, '바꾼 대상 b를 지켰어야 함');
    assert.equal(w.isAlive(doctor), true);
});

test('E1217-N-06 6명 J1D1: 의사 나감 → 밤 빈 의사 차례가 열린 뒤 1초(고른 척 2초 전)에 광대 나가 판 끝 → 그 뒤 20초 흘려도 고른 척 알림·차례 끝·다음 차례·낮 알림 0, 판 그대로 ENDED', async (t) => {
    const w = H.setup(t, { id: 'e17n06', n: 6, roleCounts: { JOKER: 1, DOCTOR: 1 } });
    w.toDay();
    const joker = w.firstOf('JOKER');
    assert.equal((await w.leave(w.firstOf('DOCTOR'))).ok, true);
    await w.toNight();
    assert.equal((await w.night(joker, null)).ok, true);
    w.advance(5_000);
    assert.equal(turnRole(w), 'DOCTOR', '빈 의사 차례가 안 열림 (준비 잘못)');
    const watcher = w.byRole('CITIZEN')[0];
    w.advance(1_000);
    assert.equal((await w.leave(joker)).ok, true);
    assert.equal(w.session.phase, 'ENDED');
    const count = () => w.names(watcher).length;
    const before = count();
    w.advance(20_000);
    const extra = w.names(watcher).slice(before);
    assert.deepEqual(extra.filter((n) => ['phase_settle_started', 'night_turn_ended', 'night_turn_started', 'game_phase_changed', 'night_result_applied'].includes(n)), [], `판 끝 뒤 밤 알림: ${extra}`);
    assert.equal(w.session.phase, 'ENDED');
});
