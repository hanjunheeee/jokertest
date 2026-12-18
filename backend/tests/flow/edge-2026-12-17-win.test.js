'use strict';

// 엣지 판 돌리기 — 승패 경계: 밤 마감과 끊김 60초 탈락이 같은 ms(둘 다 승부를 냄), 낮 투표 마감과 최다 득표자 탈락이 같은 ms, 재판 마감과 피고 탈락이 같은 ms
// 목록 E1217-W-01~03 (2026-12-17 배포 전 엣지 시험), 돌리기: node --env-file=.env.test --test tests/flow/edge-2026-12-17-win.test.js
// 같은 ms 두 타이머는 먼저 걸린 것부터 돎 (가짜 시계도 같은 차례) → 어느 쪽이 먼저든 판이 한 번만 끝나고 꼬이지 않는지 봄
const test = require('node:test');
const assert = require('node:assert/strict');

const H = require('./a09-grace-harness');

const { core, desertion } = H;

async function settle() {
    for (let i = 0; i < 12; i += 1) await H.gf.flush();
}

// 그 사람이 받은 것 전부 (옛 소켓까지)
const all = (w, uuid) => (w.world.history.get(uuid) ?? []).flatMap((s) => s.received);
const winEvents = (w, uuid) => all(w, uuid).filter((e) => e.payload?.winResult);

// 전적 저장 가짜를 세는 것으로 바꿔 끼움
function countRecords() {
    const records = [];
    H.T.__setGameResultPersistForTests(async (record) => { records.push(record); return { ok: true }; });
    return records;
}

test('E1217-W-01 5명 J1(의사 없음): 시민 2명 나가 1:2 → 투표 시작에 시민 X 끊김 → 밤 광대가 차례 마감 5초 전에 V 고름(당김 없음) → 밤 마감 = X 끊김 60초 같은 ms → 판 끝 한 번(광대 승), 전적 한 번, 끝 뒤 단계 알림 없음', async (t) => {
    const w = H.setup(t, { id: 'e17w01', n: 5, roleCounts: { JOKER: 1, DOCTOR: 0 } });
    const records = countRecords();
    w.toDay();
    const joker = w.firstOf('JOKER');
    const [c1, c2, x, v] = w.nonJokers();
    assert.equal((await w.leave(c1)).ok, true);
    assert.equal((await w.leave(c2)).ok, true);
    assert.notEqual(w.session.phase, 'ENDED');
    w.toVote();
    const s = w.now();
    await w.disconnect(x);
    await w.voteAll(() => null);
    // X가 안 내서 다 안 참 → 투표 마감(30초)에 밤, 광대 차례 마감 = s + 60초
    w.advanceTo(s + 30_000);
    assert.equal(w.session.phase, 'NIGHT');
    assert.equal(w.session.nightTurnDeadline, s + 60_000, '밤 마감과 끊김 60초가 같은 ms가 아님 (준비 잘못)');
    w.advanceTo(s + 55_000);
    assert.equal((await w.night(joker, v)).ok, true);
    w.advanceTo(s + 60_000);
    await settle();
    assert.equal(w.session.phase, 'ENDED');
    assert.equal(w.session.winResult.winner, 'JOKER');
    assert.equal(records.length, 1, '전적은 한 번만');
    for (const u of [joker, v]) {
        assert.equal(winEvents(w, u).length, 1, `${u} 판 끝 알림 수`);
        const list = all(w, u);
        const after = list.slice(list.findIndex((e) => e.payload?.winResult) + 1).map((e) => e.event);
        assert.equal(after.filter((n) => ['game_phase_changed', 'day_phase_changed', 'night_turn_started'].includes(n)).length, 0, `${u} 끝 뒤 단계 알림: ${after}`);
    }
    // 둘 중 하나만 죽음 (V가 밤에 죽었으면 X는 탈락 안 함, X가 먼저 탈락했으면 V는 안 죽음)
    const deadNow = [x, v].filter((u) => !w.isAlive(u));
    assert.equal(deadNow.length, 1, `죽은 사람: ${deadNow}`);
    // [지금 동작] 먼저 걸린 끊김 60초(투표 시작 때)가 먼저 돎 → X 탈락으로 1:1 광대 승, 밤 암살은 안 일어남(V 삶), X는 탈주
    assert.deepEqual(deadNow, [x]);
    assert.notEqual(desertion.getDesertionBlock(x), null, 'X 탈주 막힘 없음');
    assert.equal(records[0].players.find((p) => p.user_id === x).death_reason, 'DISCONNECT');
    w.advance(300_000);
    await settle();
    assert.equal(records.length, 1);
});

test('E1217-W-02 6명 J1D1 투표 90초: 투표 30초째 X 끊김 → 다른 사람 모두 X 찍음 → 투표 마감 = X 탈락 같은 ms → 재판 없이 밤(피고 끊김/없음), X 탈락 한 번, 그 밤 끝까지 감', async (t) => {
    const w = H.setup(t, { id: 'e17w02', n: 6, roleCounts: { JOKER: 1, DOCTOR: 1 }, settings: { dayVoteTime: 90 } });
    w.toVote();
    const s = w.now();
    const x = w.byRole('CITIZEN')[0];
    w.advance(30_000);
    await w.disconnect(x);
    await w.voteAll(() => x);
    assert.equal(w.session.dayPhaseDeadline, s + 90_000);
    w.advanceTo(s + 90_000);
    await settle();
    assert.notEqual(w.session.phase, 'TRIBUNAL', '탈락한 사람으로 재판이 열림');
    assert.equal(w.isAlive(x), false, 'X가 60초에 탈락 안 함');
    const watcher = w.firstOf('DOCTOR');
    assert.equal(w.got(watcher, 'player_eliminated').filter((p) => p.victimUuid === x).length, 1);
    assert.equal(w.got(watcher, 'tribunal_started').length, 0);
    await w.quickNight();
    assert.equal(w.session.phase, 'DAY');
    assert.equal(w.session.dayIndex, 2);
});

test('E1217-W-03 6명 J1D1 재판 120초: 재판 60초째 피고 끊김, 유죄 2표만 → 재판 마감 = 피고 탈락 같은 ms → 피고 한 번만 죽음(처형이든 탈락이든), 재판 결과 알림 한 번, 밤 한 번', async (t) => {
    const w = H.setup(t, { id: 'e17w03', n: 6, roleCounts: { JOKER: 1, DOCTOR: 1 }, settings: { tribunalTime: 120 } });
    const d = w.byRole('CITIZEN')[0];
    await w.toTribunal(d);
    const opened = w.now();
    const deadline = w.session.tribunalDeadline ?? w.session.tribunal?.deadline;
    w.advance(deadline - opened - 60_000);
    await w.disconnect(d);
    const voters = core.getTribunalVoterUuids(w.session, d).slice(0, 2);
    for (const u of voters) assert.equal((await w.cast(u, 'GUILTY')).ok, true);
    w.advanceTo(deadline);
    await settle();
    assert.equal(w.isAlive(d), false);
    const watcher = w.firstOf('JOKER');
    const resolved = w.got(watcher, 'tribunal_vote_resolved');
    const eliminated = w.got(watcher, 'player_eliminated').filter((p) => p.victimUuid === d);
    assert.equal(resolved.length, 1, `재판 결과 알림 수 ${resolved.length}`);
    assert.ok(eliminated.length <= 1);
    assert.equal(w.got(watcher, 'night_turn_started').filter((p) => p.role === 'JOKER' && p.dayIndex === 1).length, 1, '밤 차례가 두 번 열림');
    assert.equal(w.session.phase, 'NIGHT');
    // [지금 동작] 재판 마감 타이머가 먼저 걸려 먼저 돎 → 유죄 2:0 처형, 끊김 탈락 알림 없음
    assert.equal(w.session.players.get(d).deathReason, 'EXECUTION');
    assert.equal(eliminated.length, 0);
});
