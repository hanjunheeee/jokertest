'use strict';

// 정원이 다 차야 시작 + 구성 방식 하나로 합침 시험 (2026-12-05 사용자 결정)
// 정원보다 적으면 MIN_PLAYERS_NOT_MET·시작 가능 표시 false·minPlayers = 정원, 다 차면 시작, 방장이 정원을 지금 인원으로 줄이면 시작
// 자동 요청은 방 만들기·설정 바꾸기 모두 추천 구성(직접 모양)으로 저장
// 돌리기: node --env-file=.env.test --test tests/flow/a01a-full-room-start.test.js
const test = require('node:test');
const assert = require('node:assert/strict');

const { makeWorld } = require('./a01a-world');

const MIN_PLAYERS_MESSAGE = '방 정원이 다 차야 게임을 시작할 수 있습니다. 인원이 모자라면 방 설정에서 인원을 줄여주세요.';

// 다 같이 준비
async function readyAll(w, uuids) {
    for (const uuid of uuids) assert.equal((await w.ready(uuid, true)).ok, true, `${uuid} 준비 실패`);
}

for (const [maxPlayers, n] of [[6, 5], [7, 6], [10, 9]]) {
    test(`정원 ${maxPlayers} 방에 ${n}명 전원 준비 → MIN_PLAYERS_NOT_MET, canStart false, minPlayers ${maxPlayers}, 판 없음`, async (t) => {
        const w = makeWorld(t);
        const room = await w.openRoom({ prefix: `full${maxPlayers}`, n, maxPlayers });
        const view = await w.currentRoom(room.host);
        assert.equal(view.canStart, false);
        assert.equal(view.minPlayers, maxPlayers);
        const reply = await w.start(room.host);
        assert.equal(reply.ok, false);
        assert.equal(reply.code, 'MIN_PLAYERS_NOT_MET');
        assert.equal(reply.message, MIN_PLAYERS_MESSAGE);
        assert.equal(w.nobodyStarted(room.uuids), true);
    });
}

for (const n of [5, 7, 10]) {
    test(`정원 ${n} 방에 ${n}명 전원 준비 → canStart true, 시작`, async (t) => {
        const w = makeWorld(t);
        const room = await w.openRoom({ prefix: `eq${n}`, n, maxPlayers: n });
        const view = await w.currentRoom(room.host);
        assert.equal(view.canStart, true);
        assert.equal(view.minPlayers, n);
        const reply = await w.start(room.host);
        assert.equal(reply.ok, true, `${reply.code} ${reply.message}`);
        for (const uuid of room.uuids) assert.equal(w.received(uuid, 'game_started').length, 1, uuid);
    });
}

test('정원 8 방에 6명 → 시작 거절, 방장이 정원 6으로 줄이고(자동 요청 → 추천 구성) 다시 준비 → 시작, 역할도 추천 구성', async (t) => {
    const w = makeWorld(t);
    const room = await w.openRoom({ prefix: 'lower', n: 6, maxPlayers: 8 });
    assert.equal((await w.start(room.host)).code, 'MIN_PLAYERS_NOT_MET');

    const updated = await w.update(room.host, { maxPlayers: 6, jokerCount: 2, roleCompositionMode: 'auto', roleCounts: undefined });
    assert.equal(updated.ok, true, updated.message);
    const view = await w.currentRoom(room.host);
    assert.equal(view.settings.roleCompositionMode, 'custom');
    assert.deepEqual(view.settings.roleCounts, { JOKER: 1, DOCTOR: 1, GUARD: 1, WITCH_HUNTER: 0 });
    assert.equal(view.settings.jokerCount, 1);
    assert.equal(view.minPlayers, 6);
    // 설정 바뀜 방송에도 바뀐 필요 인원이 실림 (화면이 시작 단추를 바로 다시 계산)
    const broadcast = w.received(room.guests[0], 'room_settings_updated').at(-1);
    assert.equal(broadcast.minPlayers, 6);
    assert.equal(broadcast.canStart, false);

    await readyAll(w, room.uuids);
    const reply = await w.start(room.host);
    assert.equal(reply.ok, true, `${reply.code} ${reply.message}`);
    const [payload] = w.received(room.host, 'game_started');
    assert.deepEqual(payload.state.roomSettingsSource.settings.roleCounts, { JOKER: 1, DOCTOR: 1, GUARD: 1, WITCH_HUNTER: 0 });
});

test('정원 7 방 5명, 방장이 직접 구성 그대로 두고 정원만 5로 줄임 → 시작 (J1D1G1W1, 귀족 1명)', async (t) => {
    const w = makeWorld(t);
    const room = await w.openRoom({ prefix: 'lower7', n: 5, maxPlayers: 7 });
    assert.deepEqual((await w.currentRoom(room.host)).settings.roleCounts, { JOKER: 1, DOCTOR: 1, GUARD: 1, WITCH_HUNTER: 1 });
    const updated = await w.update(room.host, { maxPlayers: 5 });
    assert.equal(updated.ok, true, updated.message);
    await readyAll(w, room.uuids);
    const reply = await w.start(room.host);
    assert.equal(reply.ok, true, `${reply.code} ${reply.message}`);
});

test('방 만들기 구성 방식 안 보냄, 정원 8·광대 1 → 방 설정은 직접 + 추천 구성(광대 2)', async (t) => {
    const w = makeWorld(t);
    w.connect('rec8-0');
    const created = await w.create('rec8-0', { maxPlayers: 8, jokerCount: 1 });
    assert.equal(created.ok, true, created.message);
    const view = await w.currentRoom('rec8-0');
    assert.equal(view.settings.roleCompositionMode, 'custom');
    assert.deepEqual(view.settings.roleCounts, { JOKER: 2, DOCTOR: 2, GUARD: 1, WITCH_HUNTER: 1 });
    assert.equal(view.settings.jokerCount, 2);
});

test('빠른 매칭 줄 5명(다 차면 바로 묶임) → 5명 방(정원 5), 설정은 직접 + 추천 구성(J1D1), 시작 필요 인원 5', async (t) => {
    const a10 = require('./a10-world');
    const w = a10.makeWorld(t);
    a10.matchmaking.__setRandomMatchmakingEnabledForTests(true);
    t.after(() => a10.matchmaking.__setRandomMatchmakingEnabledForTests(null));
    const uuids = Array.from({ length: 5 }, (_, i) => `queue5-${i}`);
    for (const u of uuids) {
        await w.connect(u);
        await w.send(u, 'join_matchmaking');
    }
    for (const u of uuids) assert.equal(w.count(u, 'match_found'), 1, `${u} 안 묶임`);
    const [found] = w.received(uuids[0], 'match_found');
    assert.equal(found.players.length, 5);
    assert.equal(found.minPlayers, 5);
    assert.equal(found.settings.maxPlayers, 5);
    assert.equal(found.settings.roleCompositionMode, 'custom');
    assert.deepEqual(found.settings.roleCounts, { JOKER: 1, DOCTOR: 1, GUARD: 0, WITCH_HUNTER: 0 });
    assert.equal(found.settings.jokerCount, 1);
});
