// 손님(방장 아닌 사람)이 대기방에서 브라우저·폰 "뒤로 가기"(history.back) → 앱 안 «뒤로»처럼 방을 나감 (2026-12-18)
// 예전: 막지 않아 앞 화면으로만 감 → 앞 화면이 코드 입력·상점처럼 enter_lobby 를 안 보내는 곳이면 서버에 방 자리가 남음
// 돌리기: node --experimental-test-module-mocks --test tests/a01-room/guest-browser-back.test.js
import test from "node:test"
import assert from "node:assert/strict"
import { dom } from "../helpers/domSetup.mjs"

const React = await import("react")
const { render, act, cleanup } = await import("@testing-library/react")
const { createMemoryRouter, RouterProvider } = await import("react-router-dom")
const { useMatchingPage } = await import("../../src/domains/game/matching/hooks/useMatchingPage.js")
const { useMatchingBrowserBack } = await import("../../src/domains/game/matching/hooks/useMatchingBrowserBack.js")
const { shouldBlockMatchingPop } = await import("../../src/domains/game/matching/utils/matchingBrowserBack.js")
const { useMatchingStore } = await import("../../src/domains/game/matching/store/matchingStore.js")
const { useFakeSocket, signIn, resetAll, roomOf, installDialogs, installFakeFetch, flush } = await import("./a01b-helpers.mjs")
const { setAppConfirmHandler, appConfirm } = await import("../../src/shared/utils/appConfirm.js")

const h = React.createElement

// 손에 쥔 확인 창 (시험 끝에 남은 창은 취소로 닫음)
let held = []
test.afterEach(() => {
  for (const one of held) one.resolve(false)
  held = []
  cleanup()
  resetAll()
  setAppConfirmHandler(null)
})

// 데이터 라우터로 앞 화면(from) → /game-matching 순서로 쌓고 손님(guest-1)으로 대기방 훅을 그림
// 그 밖의 주소는 빈 화면 (enter_lobby 보내는 화면도 안 그림 → 방 나가기는 오직 leave_room 으로만 셈)
async function setupGuest({ from = "/roomInvite", me = "guest-1" } = {}) {
  signIn(me)
  const dialogs = installDialogs(dom)
  installFakeFetch()
  const fake = useFakeSocket()
  const room = roomOf({ n: 3, max: 5 })
  fake.answer("get_current_room", { ok: true, room })
  useMatchingStore.getState().setRoom(room)
  const page = { current: null }
  function MatchingProbe() {
    page.current = useMatchingPage()
    return null
  }
  const router = createMemoryRouter(
    [
      { path: "/game-matching", element: h(MatchingProbe) },
      { path: "*", element: null },
    ],
    { initialEntries: [from, "/game-matching"], initialIndex: 1 },
  )
  render(h(RouterProvider, { router }))
  await act(async () => { await flush() })
  return { fake, dialogs, router, page, path: () => router.state.location.pathname }
}

// 브라우저 뒤로 가기 (POP 한 칸 뒤로)
async function pressBrowserBack(router) {
  await act(async () => { await router.navigate(-1); await flush(10) })
}

// 앱 안 «뒤로»와 같이 나갔는지: 확인·알림 없음, leave_room 한 번, 방 목록, 방 정보 비움
function assertLeftLikeAppBack({ fake, dialogs, path }) {
  assert.deepEqual(dialogs.confirms, [], "손님인데 확인 창이 뜸")
  assert.deepEqual(dialogs.alerts, [], "알림이 뜸")
  assert.equal(fake.sentOf("leave_room").length, 1, "서버에 나가기를 안 보냄 (자리가 남음)")
  assert.equal(fake.sentOf("delete_room").length, 0)
  assert.equal(path(), "/multiplay")
  assert.equal(useMatchingStore.getState().isInRoom, false)
}

test("GBB-1 손님 + 앞 화면이 코드 입력(/roomInvite) + 브라우저 뒤로 가기 → 확인 없이 leave_room 보내고 방 목록으로", async () => {
  const ctx = await setupGuest({ from: "/roomInvite" })
  await pressBrowserBack(ctx.router)
  assertLeftLikeAppBack(ctx)
})

test("GBB-2 손님 + 앞 화면이 초대를 받은 다른 화면(/store·/mypage) + 뒤로 가기 → 같은 길 (leave_room·방 목록)", async () => {
  for (const from of ["/store", "/mypage"]) {
    const ctx = await setupGuest({ from })
    await pressBrowserBack(ctx.router)
    assertLeftLikeAppBack(ctx)
    cleanup()
    resetAll()
  }
})

test("GBB-3 손님 + 앞 화면이 enter_lobby 보내는 곳(/game-setup·/multiplay) + 뒤로 가기 → 그 화면에 기대지 않고 바로 leave_room·방 목록", async () => {
  for (const from of ["/game-setup", "/multiplay"]) {
    const ctx = await setupGuest({ from })
    await pressBrowserBack(ctx.router)
    assertLeftLikeAppBack(ctx)
    cleanup()
    resetAll()
  }
})

test("GBB-4 나간 뒤 또 뒤로 가기 → 대기방으로 안 돌아옴 (앞 화면 /roomInvite, 유령 대기방 없음, leave_room 한 번만)", async () => {
  const ctx = await setupGuest({ from: "/roomInvite" })
  await pressBrowserBack(ctx.router)
  assert.equal(ctx.path(), "/multiplay")
  await pressBrowserBack(ctx.router)
  assert.equal(ctx.path(), "/roomInvite")
  assert.equal(ctx.fake.sentOf("leave_room").length, 1)
  assert.equal(useMatchingStore.getState().isInRoom, false)
  // 앞으로 가기 → 방 목록 칸 (대기방 칸은 방 목록으로 바뀌어 없음)
  await act(async () => { await ctx.router.navigate(1); await flush(10) })
  assert.equal(ctx.path(), "/multiplay")
})

test("GBB-5 손님이 연결 끊긴 채 뒤로 가기 → 앱 안 «뒤로»와 같음 (알림·확인 없이 leave_room 보내 두고 방 목록)", async () => {
  const ctx = await setupGuest({ from: "/roomInvite" })
  ctx.fake.connected = false
  await pressBrowserBack(ctx.router)
  assertLeftLikeAppBack(ctx)
})

test("GBB-6 손님 앱 안 «뒤로»(handleBack)와 브라우저 뒤로 가기가 보내는 것·도착이 같음", async () => {
  const viaApp = await setupGuest({ from: "/roomInvite" })
  await act(async () => { viaApp.page.current.handleBack(); await flush(10) })
  const appSent = viaApp.fake.sent.map((s) => s.event).filter((e) => e !== "get_current_room")
  const appPath = viaApp.path()
  cleanup()
  resetAll()
  const viaBrowser = await setupGuest({ from: "/roomInvite" })
  await pressBrowserBack(viaBrowser.router)
  const browserSent = viaBrowser.fake.sent.map((s) => s.event).filter((e) => e !== "get_current_room")
  assert.deepEqual(browserSent, appSent)
  assert.equal(viaBrowser.path(), appPath)
})

test("GBB-7 손님 «뒤로»는 막기가 붙어도 다시 그릴 때 같은 함수 (모바일 틀 «뒤로» 다시 걸기 반복 막음)", async () => {
  const { page } = await setupGuest()
  const first = page.current
  await act(async () => { useMatchingStore.getState().setPlayerReady?.("guest-1", true); await flush() })
  assert.equal(page.current.handleBack, first.handleBack)
  assert.equal(page.current.deleteRoom, first.deleteRoom)
})

// 훅만 따로: 판이 막 시작됨·확인 창이 떠 있음·방 밖
async function mountHook(props) {
  const calls = []
  function Probe() {
    useMatchingBrowserBack({ ...props, onBack: () => calls.push("back") })
    return null
  }
  const router = createMemoryRouter(
    [{ path: "/game-matching", element: h(Probe) }, { path: "*", element: null }],
    { initialEntries: ["/roomInvite", "/game-matching"], initialIndex: 1 },
  )
  render(h(RouterProvider, { router }))
  await act(async () => { await flush() })
  return { calls, router }
}

test("GBB-8 판이 막 시작된 순간 손님 뒤로 가기 → 대기방에 머물고 나가지 않음 (인게임 이동에 맡김)", async () => {
  const { calls, router } = await mountHook({ isHost: false, isGuest: true, isInGame: true })
  await pressBrowserBack(router)
  assert.equal(router.state.location.pathname, "/game-matching")
  assert.deepEqual(calls, [])
})

test("GBB-9 확인 창이 떠 있을 때 손님 뒤로 가기 → 머물기만 (창 답이 그대로 옴)", async () => {
  const opened = []
  held = opened
  setAppConfirmHandler((message) => new Promise((resolve) => { opened.push({ message, resolve }) }))
  const { calls, router } = await mountHook({ isHost: false, isGuest: true, isInGame: false })
  const other = appConfirm("다른 확인")
  await pressBrowserBack(router)
  assert.equal(router.state.location.pathname, "/game-matching")
  assert.deepEqual(calls, [])
  await act(async () => { opened[0].resolve(true); await flush() })
  assert.equal(await other, true)
  await pressBrowserBack(router)
  assert.deepEqual(calls, ["back"])
})

test("GBB-10 방 밖(방이 이미 사라짐·추방으로 비워짐) → 막지 않음", async () => {
  const { calls, router } = await mountHook({ isHost: false, isGuest: false, isInGame: false })
  await pressBrowserBack(router)
  assert.equal(router.state.location.pathname, "/roomInvite")
  assert.deepEqual(calls, [])
})

test("GBB-11 막기 판단: 손님도 뒤로(POP)만 막고 앞으로 가기·밀어 넣기·바꿔 넣기·방 밖은 안 막음", () => {
  assert.equal(shouldBlockMatchingPop({ historyAction: "POP", isGuest: true, currentIdx: 3, nextIdx: 2 }), true)
  assert.equal(shouldBlockMatchingPop({ historyAction: "POP", isGuest: true }), true)
  assert.equal(shouldBlockMatchingPop({ historyAction: "POP", isGuest: true, currentIdx: 3, nextIdx: 4 }), false)
  assert.equal(shouldBlockMatchingPop({ historyAction: "PUSH", isGuest: true }), false)
  assert.equal(shouldBlockMatchingPop({ historyAction: "REPLACE", isGuest: true }), false)
  assert.equal(shouldBlockMatchingPop({ historyAction: "POP", isHost: false, isGuest: false, currentIdx: 3, nextIdx: 2 }), false)
})

// ── 진짜 브라우저 history (createBrowserRouter + jsdom history, history.go 가 늦게 끝남) ──
// 라우터는 막을 때 history.go 로 주소를 대기방 칸으로 되돌리는데 이것은 늦게 끝남 → 그 전에 방 목록으로 바꿔 넣으면
// 앞 화면 칸(코드 입력)이 방 목록으로 바뀌고 주소창은 대기방, 화면은 방 목록이 됨 (막은 뒤 되돌림을 기다려야 함)
// 진짜 브라우저처럼 되돌림(history.go)을 40ms 늦게 끝나게 둠 (jsdom 은 너무 빨라 순서가 안 드러남)
const { createBrowserRouter } = await import("react-router-dom")
const waitMs = (ms) => new Promise((resolve) => { setTimeout(resolve, ms) })

test("GBB-12 진짜 브라우저 history: 손님 뒤로 가기 → 주소창·화면 모두 /multiplay, 또 뒤로 → 코드 입력, 다시 앞으로 → 방 목록 (대기방 칸 없음)", async () => {
  signIn("guest-1")
  const dialogs = installDialogs(dom)
  installFakeFetch()
  const fake = useFakeSocket()
  const room = roomOf({ n: 3, max: 5 })
  fake.answer("get_current_room", { ok: true, room })
  useMatchingStore.getState().setRoom(room)
  function MatchingProbe() {
    useMatchingPage()
    return null
  }
  window.history.replaceState(null, "", "/roomInvite")
  const realGo = window.history.go.bind(window.history)
  window.history.go = (delta) => { setTimeout(() => realGo(delta), 40) }
  const router = createBrowserRouter(
    [{ path: "/game-matching", element: h(MatchingProbe) }, { path: "*", element: null }],
    { window: dom.window },
  )
  render(h(RouterProvider, { router }))
  await act(async () => { await router.navigate("/game-matching"); await flush() })
  assert.equal(window.location.pathname, "/game-matching")

  // act 밖에서 누름: act 안이면 React 가 효과를 act 끝(되돌림 뒤)까지 미뤄 진짜 브라우저 순서가 안 나옴
  window.history.back()
  await waitMs(200)
  await act(async () => { await flush(10) })
  assert.equal(router.state.location.pathname, "/multiplay", "화면(라우터)")
  assert.equal(window.location.pathname, "/multiplay", "주소창")
  assert.equal(fake.sentOf("leave_room").length, 1)
  assert.deepEqual(dialogs.confirms, [])

  await act(async () => { window.history.back(); await waitMs(200); await flush(10) })
  assert.equal(router.state.location.pathname, "/roomInvite", "또 뒤로 → 코드 입력 (화면)")
  assert.equal(window.location.pathname, "/roomInvite", "또 뒤로 → 코드 입력 (주소창)")

  await act(async () => { window.history.forward(); await waitMs(200); await flush(10) })
  assert.equal(window.location.pathname, "/multiplay", "앞으로 → 방 목록 (대기방 칸은 방 목록으로 바뀜)")
  assert.equal(fake.sentOf("leave_room").length, 1)
  router.dispose()
  delete window.history.go
})

// ── 끊긴 동안 추방 안내(kickNotice)가 안 깨지는지: 끊긴 손님이 뒤로 가기 → 방 목록이 enter_lobby { kickNotice: true } → 안내 창 ──
const { screen } = await import("@testing-library/react")
const { default: GameMatchingPage } = await import("../../src/domains/game/matching/pages/GameMatchingPage.jsx")
const { default: MultiplayEntryPage } = await import("../../src/domains/game/mode/pages/MultiplayEntryPage.jsx")
const { ROOM_MESSAGES } = await import("../../src/domains/game/matching/constants/roomMessages.js")
const KN = await import("../../src/domains/game/matching/utils/kickNotice.js")

test("GBB-13 끊긴 채 손님 뒤로 가기(그사이 추방됨) → 방 목록에서 '추방 안내' 창이 그대로 뜸, 알림 창 없음", async () => {
  signIn("guest-1", "사람2")
  const dialogs = installDialogs(dom)
  installFakeFetch()
  const fake = useFakeSocket()
  fake.connected = false
  fake.answer("get_public_rooms", { ok: true, rooms: [] })
  fake.answer("enter_lobby", {
    ok: true, redirect: null, gameId: null,
    kickNotice: { id: "n-1", roomId: "room-1", roomInstanceId: "inst-1", bootEpoch: "boot-1", targetMembershipId: "m-guest-1", kickedAt: 1 },
  })
  useMatchingStore.getState().setRoom(roomOf({ n: 5, max: 6 }))
  const router = createMemoryRouter(
    [
      { path: "/game-matching", element: h(GameMatchingPage) },
      { path: "/multiplay", element: h(MultiplayEntryPage) },
      { path: "*", element: null },
    ],
    { initialEntries: ["/roomInvite", "/game-matching"], initialIndex: 1 },
  )
  try {
    render(h(RouterProvider, { router }))
    await act(async () => { await flush(10) })
    await act(async () => { await router.navigate(-1); await flush(20) })
    assert.equal(router.state.location.pathname, "/multiplay")
    assert.equal(fake.sentOf("leave_room").length, 1)
    assert.deepEqual(fake.sentOf("enter_lobby").at(-1), { kickNotice: true })
    assert.equal(screen.queryByRole("alert")?.textContent ?? null, ROOM_MESSAGES.ROOM_KICKED)
    assert.deepEqual(dialogs.alerts, [])
  } finally {
    useMatchingStore.getState().dismissMatchingLobbyNotice()
    KN.__resetKickNoticeMemoryForTests()
  }
})
