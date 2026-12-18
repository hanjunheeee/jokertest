'use strict';

// 대기방 "방에 있음" 확인 순번 장부 정리 시험 (버그 조사 2026-12-17 낮음-7)
// 나가기만 칸을 지우고 판 시작·방 삭제는 안 지워 사람마다 쌓이던 것, 돌리기: node --env-file=.env.test --test tests/flow/bugfix-2026-12-17-room-presence.test.js
const test = require('node:test');
const assert = require('node:assert/strict');

const { makeWorld } = require('./a01b-world');
const { presenceConfirmedTick } = require('../../socket/matchmaking/core/state');

// 방 하나 (방장 = 첫 사람), n명, 전원 방 확인(get_current_room)으로 순번 칸 생김
async function confirmedRoom(w, prefix, n) {
    const [host, ...guests] = w.names(prefix, n);
    const r = await w.openRoom({ host, guests, maxPlayers: Math.max(n, 5) });
    for (const uuid of r.uuids) assert.ok(await w.currentRoom(uuid), `${uuid} 방 확인 실패`);
    for (const uuid of r.uuids) assert.equal(presenceConfirmedTick.has(uuid), true, `${uuid} 순번 칸 없음 (시험 준비 잘못)`);
    return r;
}

test('BUG-1217-L7a 방장 delete_room → 방 사람들 확인 순번 칸이 다 지워짐', async (t) => {
    const w = makeWorld(t);
    const r = await confirmedRoom(w, 'bf7a', 3);
    assert.equal((await w.send(r.host, 'delete_room', {})).ok, true);
    for (const uuid of r.uuids) assert.equal(presenceConfirmedTick.has(uuid), false, uuid);
});

test('BUG-1217-L7b 판 시작 → 방 사람들 확인 순번 칸이 다 지워짐', async (t) => {
    const w = makeWorld(t);
    const r = await confirmedRoom(w, 'bf7b', 5);
    await w.startRoom(r);
    for (const uuid of r.uuids) assert.equal(presenceConfirmedTick.has(uuid), false, uuid);
});
