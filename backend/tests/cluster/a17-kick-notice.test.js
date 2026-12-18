'use strict'

// 서버 여러 대 — 끊긴 동안 추방 안내: n1 방에서 끊긴 채 쫓겨난 사람이 n2로 다시 붙어도 방 확인·방 목록에서 받음, 화면이 띄웠다고 알리면 어느 Node에서도 없음 (n1·n2 둘 다 진짜 코드, 메모리 Redis)
// 목록 A17-B-101~108, 돌리기: cd backend && node --env-file=.env.test --test --test-timeout=60000 --test-force-exit tests/cluster/a17-kick-notice.test.js
const test = require('node:test')
const assert = require('node:assert/strict')

const W = require('./a17-world')

const KN = 'socket/matchmaking/room/kickNotice'
const B = { n1: W.loadBundle({ extra: [KN] }), n2: W.loadBundle({ extra: [KN] }) }

// 지금 방 묻기 (대기방 화면 방 확인처럼 kickNotice 실음) → 답 전체
const recheck = (node, uuid) => new Promise((resolve) => node.b.MM.handleGetCurrentRoom(uuid, resolve, { kickNotice: true }))
// 방 목록 들어옴 (kickNotice 실음) → 답 전체
const enterList = (node, uuid) => new Promise((resolve) => node.b.lobbyEntry.handleEnterLobby(node.io, node.sock(uuid), uuid, resolve, { kickNotice: true }))
// 화면이 안내를 띄웠다고 알림 (kick_notice_seen { id }) → 그 Node가 안내 지움
const seen = (node, uuid, id) => node.b.x[KN].handleKickNoticeSeen(uuid, { id })
// 방장 화면 값으로 추방 요청 → 답
async function kick(node, host, target, seq = 1) {
    const room = (await recheck(node, host)).room
    return node.ask(node.b.MM.handleKickRoomPlayer, host, {
        requestId: `kick-${seq}`, bootEpoch: room.bootEpoch, roomId: room.roomId, roomInstanceId: room.roomInstanceId,
        requesterMembershipId: room.players.find((p) => p.uuid === host)?.membershipId ?? 'none',
        targetUuid: target, targetMembershipId: room.players.find((p) => p.uuid === target)?.membershipId ?? 'none',
    })
}

// n1에 방장 + 손님 하나 → { roomId, code }
async function roomWithGuest(w, host, guest) {
    w.n1.connect(host)
    const created = await w.n1.createRoom(host)
    assert.equal(created.ok, true, `방 만들기 실패: ${created.code}`)
    w.n1.connect(guest)
    const joined = await w.n1.joinByCode(guest, created.room.roomCode)
    assert.equal(joined?.event, 'room_joined', JSON.stringify(joined?.payload))
    await w.settle()
    return { roomId: created.room.roomId, code: created.room.roomCode }
}

test('A17-B-101 n1 방에서 끊긴 손님 추방 → n2로 다시 붙어 방 확인 → 안내 받음, 띄웠다고 알린 뒤 n1·n2 어디서 다시 물어도 없음', { timeout: 30000 }, async (t) => {
    const w = await W.startNodes(t, B)
    const r = await roomWithGuest(w, 'k101-host', 'k101-g')
    w.n1.drop('k101-g')
    assert.equal((await kick(w.n1, 'k101-host', 'k101-g')).ok, true)
    await w.settle()
    assert.equal((await w.n1.readKey(w.n1.dirKeys().kicked('k101-g')))?.roomId, r.roomId, 'Redis에 안내가 안 적힘')
    w.n2.connect('k101-g')
    const first = await recheck(w.n2, 'k101-g')
    assert.equal(first.room, null)
    assert.equal(first.kickNotice?.roomId, r.roomId)
    await seen(w.n2, 'k101-g', first.kickNotice.id)
    await w.settle()
    assert.deepEqual(await recheck(w.n2, 'k101-g'), { ok: true, room: null })
    w.n1.connect('k101-g')
    assert.deepEqual(await recheck(w.n1, 'k101-g'), { ok: true, room: null })
    assert.equal(await w.n1.readKey(w.n1.dirKeys().kicked('k101-g')), null)
})

test('A17-B-102 n1에서 끊긴 채 추방 → n2 방 목록(enter_lobby kickNotice) → 안내 받음, 띄웠다고 알린 뒤 다음 방 목록엔 없음', { timeout: 30000 }, async (t) => {
    const w = await W.startNodes(t, B)
    const r = await roomWithGuest(w, 'k102-host', 'k102-g')
    w.n1.drop('k102-g')
    assert.equal((await kick(w.n1, 'k102-host', 'k102-g')).ok, true)
    await w.settle()
    w.n2.connect('k102-g')
    const listed = await enterList(w.n2, 'k102-g')
    assert.equal(listed.ok, true)
    assert.equal(listed.kickNotice?.roomId, r.roomId)
    await seen(w.n2, 'k102-g', listed.kickNotice.id)
    await w.settle()
    assert.equal((await enterList(w.n2, 'k102-g')).kickNotice, undefined)
})

test('A17-B-103 n1에서 붙은 채 추방 + 화면 답(ack ok) → n2로 옮겨 방 확인해도 안내 없음 (두 번 안 뜸)', { timeout: 30000 }, async (t) => {
    const w = await W.startNodes(t, B)
    await roomWithGuest(w, 'k103-host', 'k103-g')
    const s = w.n1.sock('k103-g')
    const acks = []
    const original = s.emit.bind(s)
    s.emit = (event, payload, ack) => {
        original(event, payload)
        if (event === 'room_kicked' && typeof ack === 'function') acks.push(ack)
    }
    assert.equal((await kick(w.n1, 'k103-host', 'k103-g')).ok, true)
    await w.settle()
    assert.equal(acks.length, 1)
    acks[0]({ ok: true })
    await w.settle()
    w.n1.drop('k103-g')
    w.n2.connect('k103-g')
    assert.deepEqual(await recheck(w.n2, 'k103-g'), { ok: true, room: null })
})

test('A17-B-104 n1에서 끊긴 채 추방 → n2에서 새 방을 만들어 앉음 → n2 방 나가 방 목록 와도 옛 안내 없음', { timeout: 30000 }, async (t) => {
    const w = await W.startNodes(t, B)
    await roomWithGuest(w, 'k104-host', 'k104-g')
    w.n1.drop('k104-g')
    assert.equal((await kick(w.n1, 'k104-host', 'k104-g')).ok, true)
    await w.settle()
    w.n2.connect('k104-g')
    const made = await w.n2.createRoom('k104-g')
    assert.equal(made.ok, true, made.message)
    await w.settle()
    assert.equal(await w.n2.readKey(w.n2.dirKeys().kicked('k104-g')), null, '앉았는데 옛 안내가 남음')
    assert.equal((await enterList(w.n2, 'k104-g')).kickNotice, undefined)
})

test('A17-B-105 n1 Redis 끊긴 동안 추방 → n1 메모리로 기억 → n1에 다시 붙어 방 확인하면 안내 받음, 띄웠다고 알린 뒤엔 없음', { timeout: 30000 }, async (t) => {
    const w = await W.startNodes(t, B)
    const r = await roomWithGuest(w, 'k105-host', 'k105-g')
    w.n1.drop('k105-g')
    w.setDown('n1', true)
    assert.equal((await kick(w.n1, 'k105-host', 'k105-g')).ok, true)
    await w.settle()
    w.n1.connect('k105-g')
    const got = await recheck(w.n1, 'k105-g')
    assert.equal(got.kickNotice?.roomId, r.roomId)
    await seen(w.n1, 'k105-g', got.kickNotice.id)
    assert.deepEqual(await recheck(w.n1, 'k105-g'), { ok: true, room: null })
})

test('A17-B-106 n1에서 끊긴 채 추방 → n2 방 확인 답을 잃음 → n1로 다시 붙어 물어도 같은 안내, 받았다고 알린 뒤엔 n1·n2 모두 없음', { timeout: 30000 }, async (t) => {
    const w = await W.startNodes(t, B)
    const r = await roomWithGuest(w, 'k106-host', 'k106-g')
    w.n1.drop('k106-g')
    assert.equal((await kick(w.n1, 'k106-host', 'k106-g')).ok, true)
    await w.settle()
    w.n2.connect('k106-g')
    const lost = await recheck(w.n2, 'k106-g')
    assert.equal(lost.kickNotice?.roomId, r.roomId)
    await w.settle()
    w.n2.drop('k106-g')
    w.n1.connect('k106-g')
    const again = await recheck(w.n1, 'k106-g')
    assert.equal(again.kickNotice?.id, lost.kickNotice.id, '답을 잃으면 안내도 사라짐')
    await seen(w.n1, 'k106-g', again.kickNotice.id)
    await w.settle()
    assert.deepEqual(await recheck(w.n1, 'k106-g'), { ok: true, room: null })
    w.n2.connect('k106-g')
    assert.equal((await enterList(w.n2, 'k106-g')).kickNotice, undefined)
    assert.equal(await w.n1.readKey(w.n1.dirKeys().kicked('k106-g')), null)
})

test('A17-B-107 n1이 Redis에 안내를 쓰는 도중 n2에서 새 방에 앉음 → 쓰기가 늦게 들어가도 n2 방 나가 방 목록·방 확인에 옛 안내 없음', { timeout: 30000 }, async (t) => {
    const w = await W.startNodes(t, B)
    await roomWithGuest(w, 'k107-host', 'k107-g')
    w.n1.drop('k107-g')
    // n1의 추방 안내 Redis 쓰기를 붙잡아 둠 (n2가 앉은 뒤에 들어가게)
    const kickedKey = w.n1.dirKeys().kicked('k107-g')
    const dir = w.n1.b.cluster.directory
    const realWrite = dir.write
    const held = []
    dir.write = (key, value, opts) => {
        if (key !== kickedKey) return realWrite(key, value, opts)
        return new Promise((resolve) => held.push(() => resolve(realWrite(key, value, opts))))
    }
    t.after(() => { dir.write = realWrite })
    assert.equal((await kick(w.n1, 'k107-host', 'k107-g')).ok, true)
    await w.settle()
    assert.equal(held.length, 1, 'n1 안내 쓰기를 못 잡음')
    // 추방 뒤 시간이 조금 흐르고 n2에서 새 방
    await new Promise((resolve) => setTimeout(resolve, 5))
    w.n2.connect('k107-g')
    const made = await w.n2.createRoom('k107-g')
    assert.equal(made.ok, true, made.message)
    await w.settle()
    // 이제야 n1 쓰기가 들어감
    held[0]()
    await w.settle()
    assert.equal((await enterList(w.n2, 'k107-g')).kickNotice, undefined, '앉은 뒤 늦게 들어온 옛 안내가 뜸')
    assert.deepEqual(await recheck(w.n2, 'k107-g'), { ok: true, room: null })
})

test('A17-B-108 n2에서 새 방에 앉은 뒤 그 방에서 끊긴 채 추방 → 새 추방 안내는 받음 (앉은 표시가 새 안내를 막지 않음)', { timeout: 30000 }, async (t) => {
    const w = await W.startNodes(t, B)
    await roomWithGuest(w, 'k108-host', 'k108-g')
    w.n1.drop('k108-g')
    assert.equal((await kick(w.n1, 'k108-host', 'k108-g')).ok, true)
    await w.settle()
    w.n2.connect('k108-host2')
    const made = await w.n2.createRoom('k108-host2')
    assert.equal(made.ok, true, made.message)
    w.n2.connect('k108-g')
    const joined = await w.n2.joinByCode('k108-g', made.room.roomCode)
    assert.equal(joined?.event, 'room_joined', JSON.stringify(joined?.payload))
    await w.settle()
    await new Promise((resolve) => setTimeout(resolve, 5))
    w.n2.drop('k108-g')
    assert.equal((await kick(w.n2, 'k108-host2', 'k108-g')).ok, true)
    await w.settle()
    w.n2.connect('k108-g')
    assert.equal((await recheck(w.n2, 'k108-g')).kickNotice?.roomId, made.room.roomId)
})
