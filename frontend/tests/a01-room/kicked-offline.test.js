// 화면 상태 시험: 끊긴 동안 추방된 사람 — 다시 붙어 방 확인·방 목록에서 서버가 준 추방 안내(kickNotice)를 기존 "추방 안내" 창으로 한 번만 띄움
// room_kicked를 받아 띄우면 서버에 답(ack), 방 확인·방 목록 답의 안내를 띄우면 kick_notice_seen으로 알려 다시 안 오게 함, 같은 추방은 새로고침·새 탭에서도 두 번 안 뜸, 남의·다른 계정·낡은 답 안내는 안 뜸
// 목록 A01-F-740~756, 돌리기: node --experimental-test-module-mocks --test tests/a01-room/kicked-offline.test.js
import test from "node:test"
import assert from "node:assert/strict"
import { dom } from "../helpers/domSetup.mjs"

const React = await import("react")
const { render, screen, act, cleanup } = await import("@testing-library/react")
const { MemoryRouter, Routes, Route, useLocation } = await import("react-router-dom")
const { useGameSessionSocketEvents } = await import("../../src/domains/game/ingame/hooks/useGameSessionSocketEvents.js")
const { default: GameMatchingPage } = await import("../../src/domains/game/matching/pages/GameMatchingPage.jsx")
const { default: MultiplayEntryPage } = await import("../../src/domains/game/mode/pages/MultiplayEntryPage.jsx")
const { useMatchingStore } = await import("../../src/domains/game/matching/store/matchingStore.js")
const { ROOM_MESSAGES } = await import("../../src/domains/game/matching/constants/roomMessages.js")
const { createRoomHandlers } = await import("../../src/domains/game/ingame/hooks/sessionEvents/roomHandlers.js")
const K = await import("../../src/domains/game/matching/utils/kickNotice.js")
const { useFakeSocket, signIn, resetAll, roomOf, installDialogs, installFakeFetch, flush, HOLD } = await import("./a01b-helpers.mjs")

const h = React.createElement
test.afterEach(() => {
  cleanup()
  resetAll()
  useMatchingStore.getState().dismissMatchingLobbyNotice()
  K.__resetKickNoticeMemoryForTests()
})

function WhereAmI() {
  const location = useLocation()
  return h("output", { "data-testid": "where" }, location.pathname)
}

function SessionEvents({ children }) {
  useGameSessionSocketEvents()
  return children
}

// 진짜 대기방·방 목록 화면, start = 처음 주소
function renderApp(start = "/game-matching") {
  return render(h(MemoryRouter, { initialEntries: [start] },
    h(SessionEvents, null,
      h(WhereAmI),
      h(Routes, null,
        h(Route, { path: "/game-matching", element: h(GameMatchingPage) }),
        h(Route, { path: "/multiplay", element: h(MultiplayEntryPage) }),
      ))))
}

// 서버가 방 확인·방 목록 답에 싣는 추방 안내 모양 (backend room/kickNotice.js)
const notice = (extra = {}) => ({
  id: "n-1", roomId: "room-1", roomInstanceId: "inst-1", bootEpoch: "boot-1", targetMembershipId: "m-guest-1", kickedAt: 1, ...extra,
})
// 서버가 대상에게 보내는 room_kicked 모양
const kickedPayload = (extra = {}) => ({
  roomId: "room-1", roomInstanceId: "inst-1", bootEpoch: "boot-1", targetUuid: "guest-1", targetMembershipId: "m-guest-1", ...extra,
})

// 손님(guest-1)으로 로그인, seated면 대기방 값을 들고 있음(끊겼다 붙음), 아니면 빈 탭(새로고침·새 탭)
function asGuest({ seated = true } = {}) {
  signIn("guest-1", "사람2")
  const dialogs = installDialogs(dom)
  installFakeFetch()
  const fake = useFakeSocket()
  fake.answer("get_public_rooms", { ok: true, rooms: [] })
  if (seated) useMatchingStore.getState().setRoom(roomOf({ n: 5, max: 6 }))
  return { fake, dialogs }
}

const settle = async () => { await act(async () => { await flush(20) }) }
const noticeText = () => screen.queryByRole("alert")?.textContent ?? null

test("A01-F-740 대기방에서 다시 붙어 방 확인 → 답 room:null + 추방 안내 → 방 목록으로, '추방 안내' 창 글 ROOM_KICKED, 'ROOM_GONE' 알림 창 없음", async () => {
  const { fake, dialogs } = asGuest()
  fake.answer("get_current_room", { ok: true, room: null, kickNotice: notice() })
  renderApp()
  await settle()
  assert.equal(screen.getByTestId("where").textContent, "/multiplay")
  assert.equal(useMatchingStore.getState().isInRoom, false)
  assert.equal(noticeText(), ROOM_MESSAGES.ROOM_KICKED)
  assert.deepEqual(dialogs.alerts, [])
  // 방 확인은 kickNotice를 실어 보냄
  assert.deepEqual(fake.sentOf("get_current_room")[0], { kickNotice: true })
})

test("A01-F-741 새로고침·새 탭(방 값 없음)으로 대기방 주소 → 방 확인 답에 추방 안내 → 방 목록 '추방 안내' 창, 알림 창 없음", async () => {
  const { fake, dialogs } = asGuest({ seated: false })
  fake.answer("get_current_room", { ok: true, room: null, kickNotice: notice() })
  renderApp()
  await settle()
  assert.equal(screen.getByTestId("where").textContent, "/multiplay")
  assert.equal(noticeText(), ROOM_MESSAGES.ROOM_KICKED)
  assert.deepEqual(dialogs.alerts, [])
})

test("A01-F-742 방 확인 답이 그냥 room:null(추방 안내 없음) → 예전처럼 ROOM_GONE 알림 창, 추방 안내 창 없음", async () => {
  const { fake, dialogs } = asGuest()
  fake.answer("get_current_room", { ok: true, room: null })
  renderApp()
  // 빈 방 재확인 8번 × 0.35초 뒤 나감
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 3500)) })
  assert.equal(screen.getByTestId("where").textContent, "/multiplay")
  assert.deepEqual(dialogs.alerts, [ROOM_MESSAGES.ROOM_GONE])
  assert.equal(useMatchingStore.getState().matchingLobbyNotice, null)
})

test("A01-F-743 방 목록(/multiplay) 열림 → enter_lobby에 { kickNotice: true }, 답에 추방 안내 → '추방 안내' 창", async () => {
  const { fake } = asGuest({ seated: false })
  fake.answer("enter_lobby", { ok: true, redirect: null, gameId: null, kickNotice: notice() })
  renderApp("/multiplay")
  await settle()
  assert.deepEqual(fake.sentOf("enter_lobby")[0], { kickNotice: true })
  assert.equal(noticeText(), ROOM_MESSAGES.ROOM_KICKED)
})

test("A01-F-744 방 목록 답에 추방 안내 없음 → 안내 창 없음", async () => {
  const { fake } = asGuest({ seated: false })
  fake.answer("enter_lobby", { ok: true, redirect: null, gameId: null })
  renderApp("/multiplay")
  await settle()
  assert.equal(noticeText(), null)
})

test("A01-F-745 room_kicked{나, 지금 방} → 서버에 답(ack { ok: true }) 한 번", () => {
  asGuest()
  const acks = []
  const { roomKicked } = createRoomHandlers({}, () => {})
  roomKicked(kickedPayload(), (reply) => acks.push(reply))
  assert.deepEqual(acks, [{ ok: true }])
  assert.equal(useMatchingStore.getState().matchingLobbyNotice, ROOM_MESSAGES.ROOM_KICKED)
})

test("A01-F-746 room_kicked{남}·옛 방 회차 → 답 안 함 (서버 기억이 남아 내 것이 아닌 추방을 지우지 않게)", () => {
  asGuest()
  const acks = []
  const { roomKicked } = createRoomHandlers({}, () => {})
  roomKicked(kickedPayload({ targetUuid: "guest-2", targetMembershipId: "m-guest-2" }), (reply) => acks.push(reply))
  roomKicked(kickedPayload({ roomInstanceId: "inst-old" }), (reply) => acks.push(reply))
  assert.deepEqual(acks, [])
})

test("A01-F-747 room_kicked로 안내를 띄우고 닫음 → 같은 추방 안내가 방 목록 답으로 또 와도 다시 안 뜸 (두 번 안 뜸)", async () => {
  const { fake } = asGuest()
  const { roomKicked } = createRoomHandlers({}, () => {})
  roomKicked(kickedPayload(), () => {})
  useMatchingStore.getState().dismissMatchingLobbyNotice()
  fake.answer("enter_lobby", { ok: true, redirect: null, gameId: null, kickNotice: notice() })
  renderApp("/multiplay")
  await settle()
  assert.equal(noticeText(), null)
  assert.equal(useMatchingStore.getState().matchingLobbyNotice, null)
})

test("A01-F-748 다른 방 회차 추방 안내는 따로 셈 → 같은 탭에서 두 번째 추방(다른 회차)은 뜸", () => {
  asGuest({ seated: false })
  assert.equal(K.showKickNotice(notice()), true)
  useMatchingStore.getState().dismissMatchingLobbyNotice()
  assert.equal(K.showKickNotice(notice()), false)
  assert.equal(useMatchingStore.getState().matchingLobbyNotice, null)
  assert.equal(K.showKickNotice(notice({ roomInstanceId: "inst-2", targetMembershipId: "m-guest-1-b" })), true)
  assert.equal(useMatchingStore.getState().matchingLobbyNotice, ROOM_MESSAGES.ROOM_KICKED)
})

test("A01-F-749 방 확인 답 받기: 다른 계정·방 있음·모양 틀림 → 안 받음, 맞는 답만 받음", () => {
  asGuest({ seated: false })
  assert.equal(K.acceptRoomCheckKickNotice({ ok: true, room: null, kickNotice: notice() }, false), false)
  assert.equal(K.acceptRoomCheckKickNotice({ ok: true, room: roomOf(), kickNotice: notice() }, true), false)
  for (const bad of [null, "n", [notice()], { roomId: "room-1" }, { roomInstanceId: "inst-1" }]) {
    assert.equal(K.acceptRoomCheckKickNotice({ ok: true, room: null, kickNotice: bad }, true), false)
  }
  assert.equal(K.acceptRoomCheckKickNotice({ ok: false, room: null, kickNotice: notice() }, true), false)
  assert.equal(useMatchingStore.getState().matchingLobbyNotice, null)
  assert.equal(K.acceptRoomCheckKickNotice({ ok: true, room: null, kickNotice: notice() }, true), true)
  assert.equal(useMatchingStore.getState().matchingLobbyNotice, ROOM_MESSAGES.ROOM_KICKED)
})

// 서버에 "안내 띄움"을 알린 것 (kick_notice_seen { id })
const seenOf = (fake) => fake.sentOf("kick_notice_seen")
const SHOWN_KEY = "mmc:matching:kick-notice-shown"

test("A01-F-750 방 확인 답의 추방 안내를 띄움 → 서버에 kick_notice_seen { id } 한 번 (서버는 그때 지움)", async () => {
  const { fake } = asGuest()
  fake.answer("get_current_room", { ok: true, room: null, kickNotice: notice() })
  renderApp()
  await settle()
  assert.equal(noticeText(), ROOM_MESSAGES.ROOM_KICKED)
  assert.deepEqual(seenOf(fake), [{ id: "n-1" }])
})

test("A01-F-751 방 목록 답의 추방 안내를 띄움 → kick_notice_seen { id }", async () => {
  const { fake } = asGuest({ seated: false })
  fake.answer("enter_lobby", { ok: true, redirect: null, gameId: null, kickNotice: notice() })
  renderApp("/multiplay")
  await settle()
  assert.equal(noticeText(), ROOM_MESSAGES.ROOM_KICKED)
  assert.deepEqual(seenOf(fake), [{ id: "n-1" }])
})

test("A01-F-752 이미 띄운 추방(room_kicked로 봄)이 방 목록 답으로 또 옴 → 글은 안 뜨지만 kick_notice_seen은 보냄 (앞 알림을 잃었어도 서버 기억 지움)", async () => {
  const { fake } = asGuest()
  const { roomKicked } = createRoomHandlers({}, () => {})
  roomKicked(kickedPayload(), () => {})
  useMatchingStore.getState().dismissMatchingLobbyNotice()
  fake.answer("enter_lobby", { ok: true, redirect: null, gameId: null, kickNotice: notice() })
  renderApp("/multiplay")
  await settle()
  assert.equal(noticeText(), null)
  assert.deepEqual(seenOf(fake), [{ id: "n-1" }])
})

test("A01-F-753 띄운 기록은 브라우저 저장소에도 → 새로고침·새 탭(이 탭 메모리 없음)에서 같은 추방이 또 와도 안 뜸, 다른 추방은 뜸", () => {
  asGuest({ seated: false })
  assert.equal(K.showKickNotice(notice()), true)
  const saved = JSON.parse(dom.window.localStorage.getItem(SHOWN_KEY))
  assert.deepEqual(saved.map((e) => e.key), ["inst-1:m-guest-1"])
  // 새 탭: 메모리는 비고 저장소만 남음
  K.__resetKickNoticeMemoryForTests()
  dom.window.localStorage.setItem(SHOWN_KEY, JSON.stringify(saved))
  useMatchingStore.getState().dismissMatchingLobbyNotice()
  assert.equal(K.showKickNotice(notice()), false)
  assert.equal(useMatchingStore.getState().matchingLobbyNotice, null)
  assert.equal(K.showKickNotice(notice({ roomInstanceId: "inst-9" })), true)
  // 30분 지난 기록은 버림
  K.__resetKickNoticeMemoryForTests()
  dom.window.localStorage.setItem(SHOWN_KEY, JSON.stringify([{ key: "inst-1:m-guest-1", at: Date.now() - 31 * 60_000 }]))
  assert.equal(K.showKickNotice(notice()), true)
  // 저장소 값이 깨져 있어도 던지지 않음
  K.__resetKickNoticeMemoryForTests()
  dom.window.localStorage.setItem(SHOWN_KEY, "{깨짐")
  assert.equal(K.showKickNotice(notice()), true)
})

test("A01-F-754 낡은 방 확인 답(그사이 소켓 바뀜)의 추방 안내 → 안 받음·안 알림 (서버가 안 지워 새 확인에 또 옴)", async () => {
  const { fake } = asGuest()
  let next = null
  fake.answer("get_current_room", () => {
    next = useFakeSocket()
    return { ok: true, room: null, kickNotice: notice() }
  })
  renderApp()
  await settle()
  assert.ok(next, "방 확인을 안 보냄")
  assert.equal(useMatchingStore.getState().matchingLobbyNotice, null)
  assert.deepEqual(seenOf(fake), [])
  assert.deepEqual(seenOf(next), [])
})

test("A01-F-755 방 목록 답이 오기 전에 다른 계정으로 바뀜 → 남의 추방 안내 안 띄움·안 알림", async () => {
  const { fake } = asGuest({ seated: false })
  fake.answer("enter_lobby", () => {
    signIn("guest-2", "사람3")
    return { ok: true, redirect: null, gameId: null, kickNotice: notice() }
  })
  renderApp("/multiplay")
  await settle()
  assert.equal(useMatchingStore.getState().matchingLobbyNotice, null)
  assert.deepEqual(seenOf(fake), [])
})

test("A01-F-756 방 목록 답이 늦게 옴(여러 대 Redis 읽기) + 그사이 새 방에 들어감 → 새 방 안 지움, 보낼 때 들던 방이 그대로면 지움", async () => {
  const { useLobbyEntryCleanup } = await import("../../src/domains/game/shared/hooks/useLobbyEntryCleanup.js")
  function Probe() {
    useLobbyEntryCleanup()
    return null
  }
  const mount = () => render(h(MemoryRouter, { initialEntries: ["/multiplay"] }, h(Routes, null, h(Route, { path: "/multiplay", element: h(Probe) }))))
  const cleared = { ok: true, redirect: null, gameId: null }

  // 보낼 땐 방 없음 → 답 오기 전에 새 방 → 답이 와도 새 방 그대로
  const { fake } = asGuest({ seated: false })
  fake.answer("enter_lobby", HOLD)
  mount()
  await settle()
  useMatchingStore.getState().setRoom(roomOf({ n: 5, max: 6, roomId: "room-new", roomInstanceId: "inst-new" }))
  await act(async () => { assert.equal(fake.release("enter_lobby", cleared), true) })
  await settle()
  assert.equal(useMatchingStore.getState().roomId, "room-new")
  assert.equal(useMatchingStore.getState().isInRoom, true)
  cleanup()

  // 보낼 때 옛 방 → 답 오기 전에 다른 방 → 안 지움
  useMatchingStore.getState().setRoom(roomOf({ n: 5, max: 6, roomId: "room-old", roomInstanceId: "inst-old" }))
  const second = useFakeSocket()
  second.answer("enter_lobby", HOLD)
  mount()
  await settle()
  useMatchingStore.getState().setRoom(roomOf({ n: 5, max: 6, roomId: "room-new", roomInstanceId: "inst-new" }))
  await act(async () => { assert.equal(second.release("enter_lobby", cleared), true) })
  await settle()
  assert.equal(useMatchingStore.getState().roomId, "room-new")
  cleanup()

  // 보낼 때 옛 방 그대로 → 지움 (예전처럼)
  useMatchingStore.getState().setRoom(roomOf({ n: 5, max: 6, roomId: "room-old", roomInstanceId: "inst-old" }))
  const third = useFakeSocket()
  third.answer("enter_lobby", cleared)
  mount()
  await settle()
  assert.equal(useMatchingStore.getState().roomId, null)
  assert.equal(useMatchingStore.getState().isInRoom, false)
})
