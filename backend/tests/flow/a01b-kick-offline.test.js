'use strict';

// 끊긴 동안 추방 흐름 시험 — 끊긴 사이 쫓겨난 사람이 다시 붙어 방 확인(get_current_room)·방 목록(enter_lobby)에 오면 "추방됨"을 한 번만 받음
// 받는 건 묻는 쪽이 kickNotice: true 를 실었을 때만, 서버는 읽기만 함 → 화면이 room_kicked에 답하거나(ack) 띄웠다고 알리면(kick_notice_seen) 지움, 다른 방에 앉으면 지움, 10분 지나면 없음
// 목록 A01-B-701~715, 돌리기: node --env-file=.env.test --test tests/flow/a01b-kick-offline.test.js
const test = require('node:test');
const assert = require('node:assert/strict');

const { makeWorld, kickTimes, assertFailed, MSG } = require('./a01b-world');

// 방 하나 (방장 = 첫 사람), n명
async function room(w, prefix, n, maxPlayers = 6) {
    const [host, ...guests] = w.names(prefix, n);
    return w.openRoom({ host, guests, maxPlayers });
}

// 다시 붙어 방 확인 (화면 useRoomCheck처럼 kickNotice 실음)
const recheck = (w, uuid, payload = { kickNotice: true }) => w.send(uuid, 'get_current_room', payload);
// 방 목록 들어옴 (화면 /multiplay처럼 kickNotice 실음)
const enterList = (w, uuid, payload = { kickNotice: true }) => w.send(uuid, 'enter_lobby', payload);
// 화면이 안내를 띄웠다고 알림 (kick_notice_seen { id }) → 서버가 그 안내를 지움
const seen = (w, uuid, id) => w.send(uuid, 'kick_notice_seen', { id });

// 받은 추방 안내가 이 방·이 자리 것인지
function assertNotice(notice, r, membershipId) {
    assert.ok(notice, '추방 안내 없음');
    assert.equal(notice.roomId, r.roomId);
    assert.equal(notice.roomInstanceId, r.instanceId);
    assert.equal(typeof notice.bootEpoch, 'string');
    assert.equal(notice.targetMembershipId, membershipId);
}

// 대상 자리 번호 (추방 전 방장이 보는 값)
async function membershipOf(w, viewer, target) {
    const current = await w.currentRoom(viewer);
    return current.players.find((p) => p.uuid === target)?.membershipId;
}

// 대상 소켓이 room_kicked에 받을 답 함수를 모아 둠 (가짜 소켓 emit은 답 함수를 버려서)
function captureKickAcks(socket) {
    const acks = [];
    const original = socket.emit.bind(socket);
    socket.emit = (event, payload, ack) => {
        original(event, payload);
        if (event === 'room_kicked' && typeof ack === 'function') acks.push(ack);
    };
    return acks;
}

test('A01-B-701 끊긴 손님을 추방 → 다시 붙어 방 확인(kickNotice) → room:null + 추방 안내(방·회차·자리 번호), 화면이 띄웠다고 알린 뒤 다시 물으면 없음', async (t) => {
    const w = makeWorld(t);
    const r = await room(w, 'k701', 3);
    const target = r.uuids[2];
    const membershipId = await membershipOf(w, r.host, target);
    w.disconnect(target);
    const kicked = await w.kick(r.host, target);
    assert.equal(kicked.ok, true, `추방 실패: ${kicked.code}`);
    assert.equal(w.count(target, 'room_kicked'), 0, '끊긴 소켓에 보냄');
    w.connect(target);
    const first = await recheck(w, target);
    assert.equal(first.ok, true);
    assert.equal(first.room, null);
    assertNotice(first.kickNotice, r, membershipId);
    assert.equal(typeof first.kickNotice.id, 'string');
    await seen(w, target, first.kickNotice.id);
    const second = await recheck(w, target);
    assert.deepEqual(second, { ok: true, room: null });
});

test('A01-B-702 kickNotice 안 실은 방 확인(초대·방 만들기 확인 등) → 답 모양 그대로 { ok, room:null }, 안내는 남아 다음 kickNotice 확인이 받음', async (t) => {
    const w = makeWorld(t);
    const r = await room(w, 'k702', 3);
    const target = r.uuids[2];
    w.disconnect(target);
    assert.equal((await w.kick(r.host, target)).ok, true);
    w.connect(target);
    assert.deepEqual(await w.send(target, 'get_current_room', {}), { ok: true, room: null });
    const later = await recheck(w, target);
    assert.equal(later.kickNotice?.roomId, r.roomId);
});

test('A01-B-703 끊긴 손님 추방 → 다시 붙어 방 목록(enter_lobby kickNotice) → 안내 받음, 띄웠다고 알린 뒤 방 확인·방 목록엔 없음', async (t) => {
    const w = makeWorld(t);
    const r = await room(w, 'k703', 3);
    const target = r.uuids[2];
    const membershipId = await membershipOf(w, r.host, target);
    w.disconnect(target);
    assert.equal((await w.kick(r.host, target)).ok, true);
    w.connect(target);
    const listed = await enterList(w, target);
    assert.equal(listed.ok, true);
    assert.equal(listed.redirect, null);
    assertNotice(listed.kickNotice, r, membershipId);
    await seen(w, target, listed.kickNotice.id);
    const again = await recheck(w, target);
    assert.equal(again.kickNotice, undefined);
    const listedAgain = await enterList(w, target);
    assert.equal(listedAgain.kickNotice, undefined);
});

test('A01-B-704 enter_lobby에 kickNotice 안 실음(로비·설정 화면) → 안내 안 줌·안 지움', async (t) => {
    const w = makeWorld(t);
    const r = await room(w, 'k704', 3);
    const target = r.uuids[2];
    w.disconnect(target);
    assert.equal((await w.kick(r.host, target)).ok, true);
    w.connect(target);
    const plain = await w.send(target, 'enter_lobby', {});
    assert.equal(plain.kickNotice, undefined);
    assert.equal((await enterList(w, target)).kickNotice?.roomId, r.roomId);
});

test('A01-B-705 붙어 있던 대상이 room_kicked 받고 답(ack ok) → 다시 붙어 방 확인·방 목록 모두 안내 없음 (두 번 안 뜸)', async (t) => {
    const w = makeWorld(t);
    const r = await room(w, 'k705', 3);
    const target = r.uuids[2];
    const acks = captureKickAcks(w.sock(target));
    assert.equal((await w.kick(r.host, target)).ok, true);
    assert.equal(w.count(target, 'room_kicked'), 1);
    assert.equal(acks.length, 1, 'room_kicked에 답 함수가 안 붙음');
    acks[0]({ ok: true });
    await w.flush();
    assert.equal((await enterList(w, target)).kickNotice, undefined);
    assert.deepEqual(await recheck(w, target), { ok: true, room: null });
});

test('A01-B-706 소켓은 붙어 보였지만 화면이 못 받음(답 없음, 반쯤 끊긴 연결) → 새 소켓으로 방 확인 → 안내 받음, 띄웠다고 알린 뒤엔 없음', async (t) => {
    const w = makeWorld(t);
    const r = await room(w, 'k706', 3);
    const target = r.uuids[2];
    const acks = captureKickAcks(w.sock(target));
    assert.equal((await w.kick(r.host, target)).ok, true);
    assert.equal(acks.length, 1);
    w.connect(target);
    const got = await recheck(w, target);
    assert.equal(got.kickNotice?.roomId, r.roomId);
    await seen(w, target, got.kickNotice.id);
    assert.equal((await recheck(w, target)).kickNotice, undefined);
    // 늦게 온 답은 아무것도 안 깸
    acks[0]({ ok: true });
    await w.flush();
    assert.equal((await enterList(w, target)).kickNotice, undefined);
});

test('A01-B-707 추방 안 된 사람(남은 손님·방장·방 밖 사람) → 방 확인·방 목록에 안내 없음', async (t) => {
    const w = makeWorld(t);
    const r = await room(w, 'k707', 4);
    const target = r.uuids[3];
    w.disconnect(target);
    assert.equal((await w.kick(r.host, target)).ok, true);
    for (const uuid of [r.host, r.uuids[1]]) {
        const reply = await recheck(w, uuid);
        assert.equal(reply.room?.roomId, r.roomId, uuid);
        assert.equal(reply.kickNotice, undefined, uuid);
    }
    w.connect('k707-outsider');
    assert.deepEqual(await recheck(w, 'k707-outsider'), { ok: true, room: null });
    assert.equal((await enterList(w, r.uuids[2])).kickNotice, undefined);
});

test('A01-B-708 끊긴 사이 추방 → 안내 보기 전에 같은 방에 다시 들어옴 → 방 확인은 그 방, 나가서 방 목록 와도 옛 안내 없음', async (t) => {
    const w = makeWorld(t);
    const r = await room(w, 'k708', 3);
    const target = r.uuids[2];
    w.disconnect(target);
    assert.equal((await w.kick(r.host, target)).ok, true);
    w.connect(target);
    await w.joinByCode(target, r.roomCode);
    assert.equal(w.lastJoined(target)?.roomId, r.roomId, JSON.stringify(w.lastFailed(target)));
    const inRoom = await recheck(w, target);
    assert.equal(inRoom.room?.roomId, r.roomId);
    assert.equal(inRoom.kickNotice, undefined);
    await w.leave(target);
    assert.equal((await enterList(w, target)).kickNotice, undefined);
});

test('A01-B-709 방 A에서 끊긴 사이 추방 → 새 탭에서 방 B를 만듦 → 방 B 확인·방 B 나간 뒤 방 목록 모두 방 A 안내 없음', async (t) => {
    const w = makeWorld(t);
    const r = await room(w, 'k709', 3);
    const target = r.uuids[2];
    w.disconnect(target);
    assert.equal((await w.kick(r.host, target)).ok, true);
    w.connect(target);
    const made = await w.send(target, 'create_room', { accessType: 'code', maxPlayers: 6, jokerCount: 1, dayDiscussionTime: 60, dayVoteTime: 60, nightActionTime: 60 });
    assert.equal(made.ok, true, made.message);
    const inB = await recheck(w, target);
    assert.equal(inB.room?.roomId, made.room.roomId);
    assert.equal(inB.kickNotice, undefined);
    await w.leave(target);
    assert.equal((await enterList(w, target)).kickNotice, undefined);
    assert.deepEqual(await recheck(w, target), { ok: true, room: null });
});

test('A01-B-710 끊긴 사이 추방 → 10분 지나 다시 붙음 → 안내 없음 (영원히 안 남음), 9분 59초엔 있음', async (t) => {
    const w = makeWorld(t);
    const a = await room(w, 'k710a', 3);
    const ta = a.uuids[2];
    w.disconnect(ta);
    assert.equal((await w.kick(a.host, ta)).ok, true);
    const b = await room(w, 'k710b', 3);
    const tb = b.uuids[2];
    w.disconnect(tb);
    assert.equal((await w.kick(b.host, tb)).ok, true);
    w.tick(10 * 60_000 - 1_000);
    w.connect(tb);
    assert.equal((await recheck(w, tb)).kickNotice?.roomId, b.roomId);
    w.tick(1_000);
    w.connect(ta);
    assert.deepEqual(await recheck(w, ta), { ok: true, room: null });
});

test('A01-B-711 끊긴 채 3번째 추방 → 안내 받음 + 그 방 코드 입장은 여전히 KICKED_TOO_MANY_TIMES (3번 규칙 그대로)', async (t) => {
    const w = makeWorld(t);
    const r = await room(w, 'k711', 3);
    const target = r.uuids[2];
    await kickTimes(w, r, target, 2);
    await w.joinByCode(target, r.roomCode);
    assert.equal(w.lastJoined(target)?.roomId, r.roomId);
    w.disconnect(target);
    assert.equal((await w.kick(r.host, target)).ok, true);
    w.connect(target);
    assert.equal((await recheck(w, target)).kickNotice?.roomId, r.roomId);
    await w.joinByCode(target, r.roomCode);
    assertFailed(w, target, 'KICKED_TOO_MANY_TIMES', MSG.KICKED_TOO_MANY_TIMES);
});

test('A01-B-712 끊긴 사이 추방 두 방(A 뒤 B) → 안내는 마지막 방 B 것 하나만', async (t) => {
    const w = makeWorld(t);
    const a = await room(w, 'k712a', 3);
    const target = a.uuids[2];
    w.disconnect(target);
    assert.equal((await w.kick(a.host, target)).ok, true);
    // 다시 붙어 (안내는 안 보고) B 방 들어갔다가 끊긴 사이 또 추방
    w.connect(target);
    const bHost = 'k712b-host';
    w.connect(bHost);
    const made = await w.send(bHost, 'create_room', { accessType: 'code', maxPlayers: 6, jokerCount: 1, dayDiscussionTime: 60, dayVoteTime: 60, nightActionTime: 60 });
    assert.equal(made.ok, true);
    await w.joinByCode(target, made.room.roomCode);
    assert.equal(w.lastJoined(target)?.roomId, made.room.roomId);
    w.disconnect(target);
    assert.equal((await w.kick(bHost, target)).ok, true);
    w.connect(target);
    const reply = await recheck(w, target);
    assert.equal(reply.kickNotice?.roomId, made.room.roomId);
    await seen(w, target, reply.kickNotice.id);
    assert.deepEqual(await recheck(w, target), { ok: true, room: null });
});

test('A01-B-713 방 확인 답을 잃음(화면이 못 받음) → 다시 방 확인하면 같은 안내가 또 옴, 화면이 받았다고 알린 뒤에야 없음', async (t) => {
    const w = makeWorld(t);
    const r = await room(w, 'k713', 3);
    const target = r.uuids[2];
    w.disconnect(target);
    assert.equal((await w.kick(r.host, target)).ok, true);
    w.connect(target);
    const lost = await recheck(w, target);
    assert.equal(lost.kickNotice?.roomId, r.roomId);
    // 답이 끊김으로 사라졌다고 보고 새 소켓으로 다시 붙어 물음
    w.disconnect(target);
    w.connect(target);
    const again = await recheck(w, target);
    assert.equal(again.kickNotice?.id, lost.kickNotice.id, '답을 잃으면 안내도 사라짐');
    await seen(w, target, again.kickNotice.id);
    assert.deepEqual(await recheck(w, target), { ok: true, room: null });
});

test('A01-B-714 방 목록(enter_lobby) 답을 잃음 → 다음 방 목록에 같은 안내, 받았다고 알린 뒤 방 목록·방 확인 모두 없음', async (t) => {
    const w = makeWorld(t);
    const r = await room(w, 'k714', 3);
    const target = r.uuids[2];
    w.disconnect(target);
    assert.equal((await w.kick(r.host, target)).ok, true);
    w.connect(target);
    const lost = await enterList(w, target);
    assert.equal(lost.kickNotice?.roomId, r.roomId);
    const again = await enterList(w, target);
    assert.equal(again.kickNotice?.id, lost.kickNotice.id);
    await seen(w, target, again.kickNotice.id);
    assert.equal((await enterList(w, target)).kickNotice, undefined);
    assert.deepEqual(await recheck(w, target), { ok: true, room: null });
});

test('A01-B-715 받았다는 알림이 틀림(다른 id·빈 값·이상한 모양) → 안 지움, 남의 알림으로 내 안내 안 지워짐', async (t) => {
    const w = makeWorld(t);
    const r = await room(w, 'k715', 4);
    const target = r.uuids[3];
    w.disconnect(target);
    assert.equal((await w.kick(r.host, target)).ok, true);
    w.connect(target);
    const first = await recheck(w, target);
    for (const bad of [{ id: 'other' }, { id: '' }, { id: 7 }, null, 'x', { id: 'x'.repeat(500) }]) {
        w.sock(target).trigger('kick_notice_seen', bad);
    }
    // 같은 id를 남(방장·다른 손님)이 보내도 내 안내는 그대로 (uuid는 서버가 소켓에서 꺼냄)
    await seen(w, r.host, first.kickNotice.id);
    await seen(w, r.uuids[1], first.kickNotice.id);
    await w.flush();
    assert.equal((await recheck(w, target)).kickNotice?.id, first.kickNotice.id);
});
