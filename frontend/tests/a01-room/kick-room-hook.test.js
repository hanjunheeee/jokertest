// 화면 상태 시험: 대기방 추방 훅 — 방장·확인 끝일 때만 추방, 꺼진 까닭 조건, 확인 창(확인 → 추방·취소 → 안 함), 성공하면 창 닫힘, 대상 목록, 요청 7칸, 결과 모름 뒤 방 다시 확인
// 목록 A01-F-539~552·540-2~540-5·547-2·552-2~552-9 (docs/게임_의도_2026-11-15/시험목록/A01b-입장-준비-추방-초대.md), 돌리기: node --experimental-test-module-mocks --test tests/a01-room/kick-room-hook.test.js
import test from "node:test"
import assert from "node:assert/strict"
import "../helpers/domSetup.mjs"

const { renderHook, act, cleanup } = await import("@testing-library/react")
const { useMatchingRoomKick } = await import("../../src/domains/game/matching/hooks/useMatchingRoomKick.js")
const { useMatchingStore } = await import("../../src/domains/game/matching/store/matchingStore.js")
const { KICK_REQUEST_STATUS: S } = await import("../../src/domains/game/ingame/hooks/useKickPlayerRequest.js")
const { setAppConfirmHandler } = await import("../../src/shared/utils/appConfirm.js")
const { useFakeSocket, signIn, resetAll, roomOf, HOLD, NO_ANSWER, flush } = await import("./a01b-helpers.mjs")

test.afterEach(() => { cleanup(); resetAll(); setAppConfirmHandler(null) })

// 확인 창(appConfirm) 대신 받기 → 뜬 글 모음, answer가 true면 확인·false면 취소
// answer: "hold"면 답을 쥐고 있다가 box.reply(true|false)로 답함
function answerConfirm(answer = true) {
  const box = { messages: [], pending: [] }
  box.reply = (value) => { for (const resolve of box.pending.splice(0)) resolve(value) }
  setAppConfirmHandler((message) => {
    box.messages.push(String(message))
    if (answer === "hold") return new Promise((resolve) => { box.pending.push(resolve) })
    return Promise.resolve(answer)
  })
  return box
}

// 줄 "추방" 누름 → 확인 창 답까지 기다림
async function pressKick(view, target) {
  await act(async () => { await view.result.current.requestKickConfirm(target); await flush() })
}

// 방에 앉히고 로그인, 가짜 소켓 끼우고 훅 그리기 (verified로 방 확인 끝 여부)
function setup({ me = "host", room = roomOf({ n: 5, max: 6 }), verified = true, confirm = true } = {}) {
  const confirmBox = answerConfirm(confirm)
  signIn(me)
  const fake = useFakeSocket()
  useMatchingStore.getState().setRoom(room)
  const view = renderHook(({ v }) => useMatchingRoomKick({ isRoomVerified: v }), { initialProps: { v: verified } })
  return { fake, view, room, confirmBox }
}

// 대상 하나 고르기 (자리 번호 붙은 그대로)
const targetOf = (view, uuid) => view.result.current.kickTargets.find((t) => t.uuid === uuid)

test("A01-F-539 방장 + 방 확인 끝 → canKick: true", () => {
  const { view } = setup()
  assert.equal(view.result.current.canKick, true)
})

test("A01-F-540 [버그 7] 방장 + 확인 전 → canKick: false, isKickHost: true (까닭 글 그릴 조건)", () => {
  const { view } = setup({ verified: false })
  assert.equal(view.result.current.canKick, false)
  assert.equal(view.result.current.isKickHost, true)
})

// 방 확인 상태 → 잠긴 까닭 글 (끊긴 창에 "확인하는 중"이 뜨지 않게 상태마다 다른 글)
const LOCKED_REASONS = [
  ["A01-F-540-2", "waiting_socket", "서버와 연결되어 있지 않아 추방할 수 없습니다."],
  ["A01-F-540-3", "checking", "방 정보를 서버에서 확인하는 중이라 아직 추방할 수 없습니다."],
  ["A01-F-540-4", "failed", "방 정보를 확인하지 못해 추방할 수 없습니다."],
]
for (const [no, status, text] of LOCKED_REASONS) {
  test(`${no} [버그 7] 방장 + 방 확인 상태 ${status} → 잠긴 까닭 글 "${text}"`, () => {
    signIn("host")
    useFakeSocket()
    useMatchingStore.getState().setRoom(roomOf({ n: 5, max: 6 }))
    const view = renderHook(() => useMatchingRoomKick({ isRoomVerified: false, roomSyncStatus: status }))
    assert.equal(view.result.current.kickLockedReason, text)
  })
}

test("A01-F-540-5 추방할 수 있을 때·손님일 때 → 잠긴 까닭 글 없음", () => {
  const host = setup()
  assert.equal(host.view.result.current.kickLockedReason, null)
  cleanup(); resetAll()
  const guest = setup({ me: "guest-1", verified: false })
  assert.equal(guest.view.result.current.kickLockedReason, null)
})

test("A01-F-541 손님 → isKickHost: false, canKick: false", () => {
  const { view } = setup({ me: "guest-1" })
  assert.equal(view.result.current.isKickHost, false)
  assert.equal(view.result.current.canKick, false)
})

test("A01-F-542 [버그 7] 창 열고 줄 추방 → 확인 → 추방 성공 답 → kickModalOpen: false", async () => {
  const { fake, view } = setup()
  fake.answer("kick_room_player", { ok: true, status: "KICKED" })
  act(() => view.result.current.openKickModal())
  assert.equal(view.result.current.kickModalOpen, true)
  await pressKick(view, targetOf(view, "guest-1"))
  assert.equal(fake.sentOf("kick_room_player").length, 1)
  assert.equal(view.result.current.kickModalOpen, false)
})

test("A01-F-543 거절 답 → 창 열림 그대로 + 오류 코드", async () => {
  const { fake, view } = setup()
  fake.answer("kick_room_player", { ok: false, code: "ALREADY_LEFT" })
  act(() => view.result.current.openKickModal())
  await pressKick(view, targetOf(view, "guest-1"))
  assert.equal(view.result.current.kickModalOpen, true)
  assert.equal(view.result.current.kickErrorCode, "ALREADY_LEFT")
})

test("A01-F-544 정원 10 · 지금 10명 → 대상 = 나 뺀 9명, 자리 번호 없는 사람 없음", () => {
  const { view } = setup({ room: roomOf({ n: 10, max: 10 }) })
  const targets = view.result.current.kickTargets
  assert.equal(targets.length, 9)
  assert.equal(targets.some((t) => t.uuid === "host"), false)
  assert.ok(targets.every((t) => typeof t.membershipId === "string" && t.membershipId.length > 0))
})

test("A01-F-544-2 추방 대상에 방 명단의 프로필 사진·테두리 id 포함", () => {
  const room = roomOf({ n: 3, max: 6 })
  room.players[1] = {
    ...room.players[1],
    accountProfilePhotoId: "player-profile-금빛가면",
    accountProfileBorderId: "profile-border-평민",
  }
  signIn("host")
  useFakeSocket()
  useMatchingStore.getState().setRoom(room)
  const view = renderHook(() => useMatchingRoomKick({ isRoomVerified: true }))
  const guest = view.result.current.kickTargets.find((t) => t.uuid === "guest-1")
  assert.equal(guest.accountProfilePhotoId, "player-profile-금빛가면")
  assert.equal(guest.accountProfileBorderId, "profile-border-평민")
})

test("A01-F-545 혼자 있는 방 (정원 5 · 1명) → 대상 0명", () => {
  const { view } = setup({ room: roomOf({ n: 1, max: 5 }) })
  assert.equal(view.result.current.kickTargets.length, 0)
})

test("A01-F-546 창 열린 채 방 확인 상태가 끊김으로(보내는 중 아님) → 창 닫힘", () => {
  const { view } = setup()
  act(() => view.result.current.openKickModal())
  view.rerender({ v: false })
  assert.equal(view.result.current.kickModalOpen, false)
})

test("A01-F-547 보내는 중 확인 상태 끊김 → 창 열림 그대로, 결과 오면 반영", async () => {
  const { fake, view } = setup()
  fake.answer("kick_room_player", HOLD)
  act(() => view.result.current.openKickModal())
  await pressKick(view, targetOf(view, "guest-1"))
  assert.equal(view.result.current.isKicking, true)
  view.rerender({ v: false })
  assert.equal(view.result.current.kickModalOpen, true, "보내는 중엔 확인을 잃어도 창이 열려 있어야 함")
  // 결과가 오면 반영 (거절 답 → 오류 코드)
  await act(async () => { fake.release("kick_room_player", { ok: false, code: "ALREADY_LEFT" }); await flush() })
  assert.equal(view.result.current.kickStatus, S.FAILED)
  assert.equal(view.result.current.kickErrorCode, "ALREADY_LEFT")
})

test("A01-F-548 성공 → 창 닫힘 → 다시 엶 → 상태 IDLE", async () => {
  const { fake, view } = setup()
  fake.answer("kick_room_player", { ok: true, status: "KICKED" })
  act(() => view.result.current.openKickModal())
  await pressKick(view, targetOf(view, "guest-1"))
  assert.equal(view.result.current.kickModalOpen, false)
  act(() => view.result.current.openKickModal())
  assert.equal(view.result.current.kickModalOpen, true)
  assert.equal(view.result.current.kickStatus, S.IDLE)
})

test("A01-F-549 대상이 나갔다 다시 들어와 자리 번호 바뀜 → 옛 줄 누름 → 확인 → NOT_READY, 보냄 0번", async () => {
  const { fake, view } = setup()
  const oldRow = targetOf(view, "guest-1")
  act(() => {
    const store = useMatchingStore.getState()
    store.removePlayer("guest-1")
    store.addPlayer({ uuid: "guest-1", nickname: "사람2", isReady: false, membershipId: "m-guest-1-again" })
  })
  await pressKick(view, oldRow)
  assert.equal(view.result.current.kickErrorCode, "NOT_READY")
  assert.equal(fake.sentOf("kick_room_player").length, 0)
})

test("A01-F-550 방장 바뀐 뒤 옛 창에서 누름 → 확인 창도 안 뜨고 보냄 0번", async () => {
  const { fake, view, confirmBox } = setup()
  const row = targetOf(view, "guest-1")
  act(() => view.result.current.openKickModal())
  act(() => useMatchingStore.getState().updateHost("guest-2"))
  await pressKick(view, row)
  assert.equal(confirmBox.messages.length, 0)
  assert.equal(fake.sentOf("kick_room_player").length, 0)
})

test("A01-F-551 요청 7칸 (정원 6): requestId·bootEpoch·roomId·roomInstanceId·requesterMembershipId·targetUuid·targetMembershipId, 다른 칸 없음", async () => {
  const { fake, view } = setup({ room: roomOf({ n: 6, max: 6 }) })
  fake.answer("kick_room_player", HOLD)
  await pressKick(view, targetOf(view, "guest-1"))
  const [sent] = fake.sentOf("kick_room_player")
  assert.deepEqual(Object.keys(sent).sort(), [
    "bootEpoch", "requestId", "requesterMembershipId", "roomId", "roomInstanceId", "targetMembershipId", "targetUuid",
  ])
  assert.equal(sent.bootEpoch, "boot-1")
  assert.equal(sent.roomId, "room-1")
  assert.equal(sent.roomInstanceId, "inst-1")
  assert.equal(sent.requesterMembershipId, "m-host")
  assert.equal(sent.targetUuid, "guest-1")
  assert.equal(sent.targetMembershipId, "m-guest-1")
  assert.equal(typeof sent.requestId, "string")
})

test("A01-F-552 결과 모름 → 결과 확인(서버도 모름) → 지금 방 묻기 답이 같은 방 → 방 명단 새로 넣음(대상 없음)", async (t) => {
  const { fake, view, room } = setup()
  t.mock.timers.enable({ apis: ["setTimeout"] })
  fake.answer("kick_room_player", NO_ANSWER)
  act(() => view.result.current.openKickModal())
  await pressKick(view, targetOf(view, "guest-1"))
  act(() => t.mock.timers.tick(8000))
  assert.equal(view.result.current.kickStatus, S.UNKNOWN)
  // 서버: 결과 모름, 지금 방은 같은 방인데 guest-1이 빠져 있음
  fake.answer("get_kick_result", { ok: true, status: "UNKNOWN" })
  fake.answer("get_current_room", { ok: true, room: { ...room, players: room.players.filter((p) => p.uuid !== "guest-1") } })
  await act(async () => { view.result.current.lookupKickResult(); await flush(10) })
  assert.equal(fake.sentOf("get_current_room").length, 1)
  assert.equal(targetOf(view, "guest-1"), undefined)
  assert.equal(useMatchingStore.getState().players.some((p) => p.uuid === "guest-1"), false)
  assert.equal(view.result.current.isAwaitingKickResolution, false)
})

test("A01-F-547-2 [버그 7] 보내는 중 연결 끊김 → 8초 뒤 결과 모름(보내는 중 아님) → 다시 붙어 창 열고 결과 확인 KICKED → 성공·창 닫힘", async (t) => {
  const { fake, view } = setup()
  t.mock.timers.enable({ apis: ["setTimeout"] })
  fake.answer("kick_room_player", NO_ANSWER)
  act(() => view.result.current.openKickModal())
  await pressKick(view, targetOf(view, "guest-1"))
  // 연결이 끊김: 소켓 id 없어짐 + 방 확인 풀림
  fake.connected = false
  fake.id = undefined
  view.rerender({ v: false })
  assert.equal(view.result.current.isKicking, true)
  act(() => t.mock.timers.tick(8000))
  assert.equal(view.result.current.kickStatus, S.UNKNOWN)
  assert.equal(view.result.current.isKicking, false, "8초가 지났는데 보내는 중에 멈춰 있음")
  assert.equal(view.result.current.canLookupKickResult, true)
  // 다시 붙음(새 소켓 id) + 방 확인 끝 → 창을 열면 결과 확인이 됨
  fake.connected = true
  fake.id = "sock-2"
  view.rerender({ v: true })
  act(() => view.result.current.openKickModal())
  assert.equal(view.result.current.kickModalOpen, true)
  fake.answer("get_kick_result", { ok: true, status: "KICKED" })
  await act(async () => { view.result.current.lookupKickResult(); await flush() })
  assert.equal(view.result.current.kickStatus, S.SUCCEEDED)
  assert.equal(view.result.current.kickModalOpen, false)
})

// 추방 확인 창 (2026-12 사용자 요청: 방장이 추방할 때 한 번 더 물음, 방 삭제와 같은 양피지 확인 창)
test("A01-F-552-2 줄 추방 → 확인 창 글에 대상 닉네임 \"사람2 님을 대기방에서 추방하시겠습니까?\" → 확인 → 보냄 1번", async () => {
  const { fake, view, confirmBox } = setup()
  fake.answer("kick_room_player", HOLD)
  act(() => view.result.current.openKickModal())
  await pressKick(view, targetOf(view, "guest-1"))
  assert.deepEqual(confirmBox.messages, ["사람2 님을 대기방에서 추방하시겠습니까?"])
  const sent = fake.sentOf("kick_room_player")
  assert.equal(sent.length, 1)
  assert.equal(sent[0].targetUuid, "guest-1")
})

test("A01-F-552-3 줄 추방 → 확인 창에서 취소 → 보냄 0번, 상태 IDLE·오류 없음, 창 열림 그대로", async () => {
  const { fake, view, confirmBox } = setup({ confirm: false })
  act(() => view.result.current.openKickModal())
  await pressKick(view, targetOf(view, "guest-1"))
  assert.equal(confirmBox.messages.length, 1)
  assert.equal(fake.sentOf("kick_room_player").length, 0)
  assert.equal(view.result.current.kickStatus, S.IDLE)
  assert.equal(view.result.current.kickErrorCode, null)
  assert.equal(view.result.current.kickModalOpen, true)
})

test("A01-F-552-4 확인 창 떠 있는 동안 같은 줄·다른 줄 또 누름 → 확인 창 1번만, 확인 → 처음 고른 대상만 보냄 1번", async () => {
  const { fake, view, confirmBox } = setup({ confirm: "hold" })
  fake.answer("kick_room_player", HOLD)
  act(() => view.result.current.openKickModal())
  let first
  act(() => { first = view.result.current.requestKickConfirm(targetOf(view, "guest-1")) })
  await act(async () => {
    await view.result.current.requestKickConfirm(targetOf(view, "guest-1"))
    await view.result.current.requestKickConfirm(targetOf(view, "guest-2"))
  })
  assert.equal(confirmBox.messages.length, 1)
  await act(async () => { confirmBox.reply(true); await first; await flush() })
  const sent = fake.sentOf("kick_room_player")
  assert.equal(sent.length, 1)
  assert.equal(sent[0].targetUuid, "guest-1")
})

test("A01-F-552-5 확인 창 떠 있는 동안 대상이 방에서 나감 → 확인 눌러도 보냄 0번, 오류 글 없음", async () => {
  const { fake, view, confirmBox } = setup({ confirm: "hold" })
  act(() => view.result.current.openKickModal())
  let pending
  act(() => { pending = view.result.current.requestKickConfirm(targetOf(view, "guest-1")) })
  act(() => useMatchingStore.getState().removePlayer("guest-1"))
  await act(async () => { confirmBox.reply(true); await pending; await flush() })
  assert.equal(fake.sentOf("kick_room_player").length, 0)
  assert.equal(view.result.current.kickErrorCode, null)
})

test("A01-F-552-6 확인 창 떠 있는 동안 방장이 남에게 넘어감 → 확인 눌러도 보냄 0번", async () => {
  const { fake, view, confirmBox } = setup({ confirm: "hold" })
  act(() => view.result.current.openKickModal())
  let pending
  act(() => { pending = view.result.current.requestKickConfirm(targetOf(view, "guest-1")) })
  act(() => useMatchingStore.getState().updateHost("guest-2"))
  await act(async () => { confirmBox.reply(true); await pending; await flush() })
  assert.equal(fake.sentOf("kick_room_player").length, 0)
  assert.equal(view.result.current.kickModalOpen, false)
})

test("A01-F-552-7 확인 창 떠 있는 동안 방 확인이 끊김(추방 잠김) → 확인 눌러도 보냄 0번 / 확인 전이면 확인 창도 안 뜸", async () => {
  const { fake, view, confirmBox } = setup({ confirm: "hold" })
  act(() => view.result.current.openKickModal())
  let pending
  act(() => { pending = view.result.current.requestKickConfirm(targetOf(view, "guest-1")) })
  view.rerender({ v: false })
  await act(async () => { confirmBox.reply(true); await pending; await flush() })
  assert.equal(fake.sentOf("kick_room_player").length, 0)
  // 잠긴 채로 누르면 확인 창 자체가 안 뜸
  await pressKick(view, targetOf(view, "guest-2"))
  assert.equal(confirmBox.messages.length, 1)
  assert.equal(fake.sentOf("kick_room_player").length, 0)
})

test("A01-F-552-8 추방 확인 창이 다른 확인 창(방 다시 확인할까요)에 덮여 답이 안 옴 → 다시 누르면 확인 창이 새로 뜨고, 확인 → 보냄 1번", async () => {
  const { fake, view } = setup()
  // 양피지 확인 창처럼 한 칸: 새 창이 뜨면 앞 창의 답은 영영 안 옴
  const slot = { messages: [], resolve: null }
  setAppConfirmHandler((message) => {
    slot.messages.push(String(message))
    return new Promise((resolve) => { slot.resolve = resolve })
  })
  const { appConfirm } = await import("../../src/shared/utils/appConfirm.js")
  fake.answer("kick_room_player", HOLD)
  act(() => view.result.current.openKickModal())
  act(() => { view.result.current.requestKickConfirm(targetOf(view, "guest-1")) })
  // 다른 훅이 확인 창을 띄워 추방 확인 창을 덮고, 사용자가 그 창에 답함
  let other
  act(() => { other = appConfirm("방 확인에 실패했어요. 다시 확인할까요?") })
  await act(async () => { slot.resolve(false); await other; await flush() })
  // 다시 추방 누름 → 막히지 않고 확인 창이 새로 뜸
  let second
  act(() => { second = view.result.current.requestKickConfirm(targetOf(view, "guest-2")) })
  assert.equal(slot.messages.length, 3)
  assert.equal(slot.messages[2], `${targetOf(view, "guest-2").nickname} 님을 대기방에서 추방하시겠습니까?`)
  await act(async () => { slot.resolve(true); await second; await flush() })
  const sent = fake.sentOf("kick_room_player")
  assert.equal(sent.length, 1)
  assert.equal(sent[0].targetUuid, "guest-2")
})

test("A01-F-552-9 덮인 추방 확인 창의 답이 늦게 와도 버림 (새로 연 창의 답만 씀)", async () => {
  const { fake, view } = setup()
  const resolvers = []
  setAppConfirmHandler(() => new Promise((resolve) => { resolvers.push(resolve) }))
  const { appConfirm } = await import("../../src/shared/utils/appConfirm.js")
  fake.answer("kick_room_player", HOLD)
  act(() => view.result.current.openKickModal())
  let first
  act(() => { first = view.result.current.requestKickConfirm(targetOf(view, "guest-1")) })
  act(() => { void appConfirm("다른 확인 창") })
  let second
  act(() => { second = view.result.current.requestKickConfirm(targetOf(view, "guest-2")) })
  assert.equal(resolvers.length, 3)
  // 처음 창 답(확인)이 늦게 옴 → 안 보냄, 새 창은 취소 → 안 보냄
  await act(async () => { resolvers[0](true); await first; await flush() })
  assert.equal(fake.sentOf("kick_room_player").length, 0)
  await act(async () => { resolvers[2](false); await second; await flush() })
  assert.equal(fake.sentOf("kick_room_player").length, 0)
})
