'use strict';

// 엣지 판 돌리기 — 대기방 추방·방장: 시작과 추방이 겹침, 끊긴(15초 기다림) 사람 추방, 추방 직후 그 사람 요청, 방장 나가기·방 삭제·정원 줄이기와 입장이 겹침, 정원 줄일 때 구성 합 넘침
// 목록 E1217-R-01~09 (2026-12-17 배포 전 엣지 시험), 돌리기: node --env-file=.env.test --test tests/flow/edge-2026-12-17-room.test.js
const test = require('node:test');
const assert = require('node:assert/strict');

const { makeWorld, flush, assertFailed } = require('./a01b-world');
const { getSessionById } = require('../../game-core/queries/byId');

// 한 번 멈춰 둘 수 있는 문 (기다림 하나): hold() → 다음 부름이 release 전까지 멈춤
function oneGate() {
    let armed = false;
    let release = () => {};
    let reach = () => {};
    let reached = Promise.resolve();
    return {
        hold() {
            armed = true;
            reached = new Promise((resolve) => { reach = resolve; });
            const opened = new Promise((resolve) => { release = resolve; });
            this.opened = opened;
            return { reached: () => reached, release: () => release() };
        },
        async pass() {
            if (!armed) return;
            armed = false;
            reach();
            await this.opened;
        },
    };
}

// 판 시작 때 읽는 외형 읽기를 멈출 수 있게 한 가짜 경제 서비스
function gatedEconomy(gate) {
    const empty = { profilePhotoId: null, profileBorderId: null };
    return {
        getPublicProfileLoadouts: async (ids) => Object.fromEntries(ids.map((id) => [id, { ...empty }])),
        getGameStartLoadouts: async (ids) => {
            await gate.pass();
            return Object.fromEntries(ids.map((id) => [id, { ...empty }]));
        },
        getEmojiPalettes: async (ids) => new Map(ids.map((id) => [id, { slots: [], owned: [] }])),
        getEmojiPalette: async () => ({ slots: [], owned: [] }),
    };
}

async function room(w, prefix, n, maxPlayers, extra = {}) {
    const [host, ...guests] = w.names(prefix, n);
    return w.openRoom({ host, guests, maxPlayers, ...extra });
}

async function readyAll(w, r) {
    for (const uuid of r.uuids) assert.equal((await w.ready(uuid, r)).ok, true, uuid);
}

// ── 추방 ──

test('E1217-R-01 정원 5 다 참·전원 준비 → 방장 start_game(외형 읽는 중 멈춤) 사이 한 명 추방 → 추방 ok, 시작 ROOM_STATE_CHANGED, 판 없음, 쫓겨난 사람 판에 없음', async (t) => {
    const gate = oneGate();
    const w = makeWorld(t, { depsOverrides: { economyService: gatedEconomy(gate) } });
    const r = await room(w, 'e17r01', 5, 5);
    await readyAll(w, r);
    const held = gate.hold();
    const startReply = w.sendLater(r.host, 'start_game', { roomId: r.roomId, expectedSettingsVersion: 1 });
    await held.reached();
    const target = r.uuids[4];
    const kicked = await w.kick(r.host, target);
    held.release();
    const started = await startReply;
    await flush();
    // 둘 다 성공은 안 됨: 쫓겨난 사람이 판에 들어가거나 4명 판이 생기면 안 됨
    assert.ok(!(kicked.ok && started.ok), `추방·시작 둘 다 성공: ${JSON.stringify({ kicked, started })}`);
    if (started.ok) {
        const s = getSessionById(started.gameId);
        assert.equal(s.players.size, 5);
        assert.equal(kicked.ok, false);
    } else {
        assert.equal(kicked.ok, true, `추방 실패: ${kicked.code}`);
        assert.equal(started.code, 'ROOM_STATE_CHANGED');
        assert.equal(w.count(target, 'game_started'), 0);
        const roster = await w.roster(r.host);
        assert.deepEqual(roster, r.uuids.slice(0, 4));
    }
});

test('E1217-R-02 정원 6·4명, 손님 끊김(15초 기다림 중) 5초째 추방 → ok·명단에서 빠짐·남은 사람 player_left_room 한 번, 15초가 지나도 또 안 옴, 다시 붙어 get_current_room → 방 없음', async (t) => {
    const w = makeWorld(t);
    const r = await room(w, 'e17r02', 4, 6);
    const gone = r.uuids[3];
    w.disconnect(gone);
    w.tick(5_000);
    const reply = await w.kick(r.host, gone);
    assert.equal(reply.ok, true, `끊긴 사람 추방 실패: ${reply.code} ${reply.message}`);
    w.tick(15_000);
    await flush();
    for (const uuid of r.uuids.slice(0, 3)) {
        const left = w.received(uuid, 'player_left_room').filter((p) => p.uuid === gone);
        assert.equal(left.length, 1, `${uuid} 나감 알림 수`);
    }
    assert.equal((await w.roster(r.host)).includes(gone), false);
    w.connect(gone);
    assert.equal(await w.currentRoom(gone), null, '쫓겨난 사람에게 방이 남음');
});

test('E1217-R-03 정원 6·4명, 추방 직후 쫓겨난 사람이 방 채팅·준비·설정 바꾸기·시작·추방 보냄 → 전부 거절, 남은 사람 받은 알림 0', async (t) => {
    const w = makeWorld(t);
    const r = await room(w, 'e17r03', 4, 6);
    const target = r.uuids[3];
    assert.equal((await w.kick(r.host, target)).ok, true);
    const marks = r.uuids.slice(0, 3).map((u) => w.sock(u).received.length);
    const chat = await w.sendLater(target, 'submit_room_chat_message', { roomId: r.roomId, text: '나 쫓겨남' });
    assert.equal(chat.ok, false);
    assert.equal((await w.ready(target, r)).ok, false);
    const settings = await w.send(target, 'update_room_settings', {
        roomId: r.roomId, requestId: 'e17r03-set', expectedSettingsVersion: 1, accessType: 'code', maxPlayers: 5,
        jokerCount: 1, dayDiscussionTime: 60, dayVoteTime: 60, nightActionTime: 60,
    });
    assert.equal(settings.ok, false);
    assert.equal((await w.send(target, 'start_game', { roomId: r.roomId, expectedSettingsVersion: 1 })).ok, false);
    const kickBack = await w.kickRaw(target, { requestId: 'e17r03-k', bootEpoch: 1, roomId: r.roomId, roomInstanceId: r.instanceId, requesterMembershipId: 'x', targetUuid: r.host, targetMembershipId: 'y' });
    assert.equal(kickBack.ok, false);
    await flush();
    r.uuids.slice(0, 3).forEach((u, i) => assert.equal(w.sock(u).received.length, marks[i], `${u} 새 알림 받음`));
    assert.deepEqual(await w.roster(r.host), r.uuids.slice(0, 3));
});

test('E1217-R-04 정원 6·3명, 같은 사람을 두 요청 id로 거의 동시에 추방 → 하나만 KICKED, 다른 하나 거절, 쫓겨난 횟수 1 (두 번 더 쫓겨나도 3번째에 막힘)', async (t) => {
    const w = makeWorld(t);
    const r = await room(w, 'e17r04', 3, 6);
    const target = r.uuids[2];
    const p1 = await w.kickPayload(r.host, target);
    const p2 = await w.kickPayload(r.host, target);
    const [a, b] = await Promise.all([w.sendLater(r.host, 'kick_room_player', p1), w.sendLater(r.host, 'kick_room_player', p2)]);
    await flush();
    assert.equal([a, b].filter((x) => x.ok).length, 1, JSON.stringify([a, b]));
    assert.equal(w.count(target, 'room_kicked'), 1);
    // 다시 들어와 두 번 더 쫓겨남 → 그 뒤 코드 입장 막힘 (앞의 겹친 추방이 한 번으로 셈)
    for (let i = 0; i < 2; i += 1) {
        await w.joinByCode(target, r.roomCode);
        assert.equal(w.lastJoined(target)?.roomId, r.roomId, '다시 들어오기 실패');
        assert.equal((await w.kick(r.host, target)).ok, true);
    }
    await w.joinByCode(target, r.roomCode);
    assertFailed(w, target, 'KICKED_TOO_MANY_TIMES');
});

// ── 방장 나가기·삭제·정원과 입장이 겹침 ──

test('E1217-R-05 방장 혼자 방, 손님 코드 입장(계정 읽는 중 멈춤) 사이 방장 leave_room → 입장 실패(방 없음), 손님에게 방 없음, 유령 방 없음', async (t) => {
    const w = makeWorld(t);
    const r = await room(w, 'e17r05', 1, 6);
    const guest = 'e17r05-guest';
    w.connect(guest);
    const held = w.gates.pause(`user:${guest}`);
    const joining = w.joinByCode(guest, r.roomCode);
    await held.reached;
    await w.leave(r.host);
    held.release();
    await joining;
    await flush();
    assert.equal(w.lastJoined(guest), undefined, '없어진 방에 들어감');
    assert.ok(w.lastFailed(guest), '실패 알림 없음');
    assert.equal(await w.currentRoom(guest), null);
    w.connect('e17r05-probe');
    await w.joinByCode('e17r05-probe', r.roomCode);
    assert.equal(w.lastJoined('e17r05-probe'), undefined, '같은 코드 방이 남음');
});

test('E1217-R-06 정원 6·3명, 손님 코드 입장(계정 읽는 중 멈춤) 사이 방장 delete_room → 입장 실패, 손님 방 없음, 남던 손님 room_deleted', async (t) => {
    const w = makeWorld(t);
    const r = await room(w, 'e17r06', 3, 6);
    const guest = 'e17r06-guest';
    w.connect(guest);
    const held = w.gates.pause(`user:${guest}`);
    const joining = w.joinByCode(guest, r.roomCode);
    await held.reached;
    assert.equal((await w.send(r.host, 'delete_room', {})).ok, true);
    held.release();
    await joining;
    await flush();
    assert.equal(w.lastJoined(guest), undefined);
    assert.ok(w.lastFailed(guest));
    assert.equal(await w.currentRoom(guest), null);
    for (const u of r.uuids.slice(1)) assert.equal(w.count(u, 'room_deleted'), 1, u);
});

test('E1217-R-07 정원 6·5명, 6번째 손님 코드 입장(계정 읽는 중 멈춤) 사이 방장이 정원 5로 줄임 → 줄이기 ok, 입장 ROOM_FULL, 명단 5명 (정원보다 많아지지 않음)', async (t) => {
    const w = makeWorld(t);
    const r = await room(w, 'e17r07', 5, 6);
    const guest = 'e17r07-guest';
    w.connect(guest);
    const held = w.gates.pause(`user:${guest}`);
    const joining = w.joinByCode(guest, r.roomCode);
    await held.reached;
    const shrink = await w.saveSettings(r.host, { maxPlayers: 5 });
    held.release();
    await joining;
    await flush();
    const now = await w.currentRoom(r.host);
    assert.ok(now.players.length <= now.settings.maxPlayers, `정원 ${now.settings.maxPlayers}에 ${now.players.length}명`);
    assert.equal(shrink.ok, true, `정원 줄이기 거절: ${shrink.code}`);
    assert.equal(now.settings.maxPlayers, 5);
    assert.equal(w.lastJoined(guest), undefined);
    assertFailed(w, guest, 'ROOM_FULL');
});

test('E1217-R-08 정원 6·5명 손님 입장 처리 중이 아닌 때: 방장이 나감과 손님 입장이 겹침(계정 읽는 중 멈춤) → 입장한 손님 명단에 있고 방장은 둘째 사람, 명단 5명', async (t) => {
    const w = makeWorld(t);
    const r = await room(w, 'e17r08', 5, 6);
    const guest = 'e17r08-guest';
    w.connect(guest);
    const held = w.gates.pause(`user:${guest}`);
    const joining = w.joinByCode(guest, r.roomCode);
    await held.reached;
    await w.leave(r.host);
    held.release();
    await joining;
    await flush();
    const now = await w.currentRoom(r.uuids[1]);
    assert.equal(now.hostUuid, r.uuids[1]);
    assert.equal(now.players.length, 5);
    assert.ok(now.players.some((p) => p.uuid === guest), '입장한 손님이 명단에 없음');
    assert.equal(w.last(guest, 'room_joined')?.roomId, r.roomId);
});

test('E1217-R-09 정원 10 J2D2G2W2(합 8)·3명 방, 구성 그대로 정원 7로 줄이기 → 거절(합 > 정원), 정원·구성·버전 그대로', async (t) => {
    const w = makeWorld(t);
    const r = await room(w, 'e17r09', 3, 10);
    const before = await w.currentRoom(r.host);
    assert.deepEqual(before.settings.roleCounts, { JOKER: 2, DOCTOR: 2, GUARD: 2, WITCH_HUNTER: 2 });
    const reply = await w.saveSettings(r.host, {
        maxPlayers: 7, roleCompositionMode: 'custom', roleCounts: { JOKER: 2, DOCTOR: 2, GUARD: 2, WITCH_HUNTER: 2 },
    });
    assert.equal(reply.ok, false, `받아들임: ${JSON.stringify(reply)}`);
    const after = await w.currentRoom(r.host);
    assert.equal(after.settings.maxPlayers, 10);
    assert.deepEqual(after.settings.roleCounts, before.settings.roleCounts);
    assert.equal(after.settingsVersion, before.settingsVersion);
});
