// 방장이 대기방에서 브라우저·폰 "뒤로 가기"(history.back) → 앱 안 «뒤로»와 같은 방 삭제 확인 창 (2026-12-18)
// 예전: 확인 창 없이 이전 화면(/game-setup)으로 가고 방장만 빠져 방이 다음 사람에게 넘어감
// 돌리기: node --experimental-test-module-mocks --test tests/a01-room/host-browser-back.test.js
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
const { setAppConfirmHandler } = await import("../../src/shared/utils/appConfirm.js")

const h = React.createElement
const DELETE_CONFIRM = "방을 삭제하면 모든 참가자가 나가게 됩니다.\n삭제하시겠습니까?"

// 손에 쥔 확인 창 (시험 끝에 남은 창은 취소로 닫음 → 다음 시험에 "창 떠 있음"이 안 남게)
let held = []
test.afterEach(() => {
  for (const one of held) one.resolve(false)
  held = []
  cleanup()
  resetAll()
  setAppConfirmHandler(null)
})

// 데이터 라우터로 /game-setup → /game-matching 순서로 쌓고 대기방 화면 훅을 그림 (앱처럼 useBlocker가 됨)
async function setupPage({ me = "host" } = {}) {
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
    { initialEntries: ["/game-setup", "/game-matching"], initialIndex: 1 },
  )
  render(h(RouterProvider, { router }))
  await act(async () => { await flush() })
  return { fake, dialogs, router, page, path: () => router.state.location.pathname }
}

// 브라우저 뒤로 가기 (POP 한 칸 뒤로)
async function pressBrowserBack(router) {
  await act(async () => { await router.navigate(-1); await flush(10) })
}

// 답을 손에 쥐는 확인 창 (열린 수·글을 세고, 시험이 answer로 답함)
function holdConfirms() {
  const opened = []
  held = opened
  setAppConfirmHandler((message) => new Promise((resolve) => { opened.push({ message, resolve }) }))
  return opened
}

test("HBB-1 방장 + 브라우저 뒤로 가기 → 주소는 대기방 그대로, 방 삭제 확인 창 (앱 안 «뒤로»와 같은 글)", async () => {
  const { fake, dialogs, router, path } = await setupPage()
  dialogs.confirmAnswer = false
  await pressBrowserBack(router)
  assert.equal(path(), "/game-matching")
  assert.deepEqual(dialogs.confirms, [DELETE_CONFIRM])
  assert.equal(fake.sentOf("delete_room").length, 0)
})

test("HBB-2 확인 창 취소 → 방·방장 그대로, 또 뒤로 가기 → 같은 확인 창 다시", async () => {
  const { fake, dialogs, router, path, page } = await setupPage()
  dialogs.confirmAnswer = false
  await pressBrowserBack(router)
  assert.equal(path(), "/game-matching")
  assert.equal(useMatchingStore.getState().isInRoom, true)
  assert.equal(page.current.isHost, true)
  assert.equal(fake.sentOf("leave_room").length, 0)
  await pressBrowserBack(router)
  assert.equal(path(), "/game-matching")
  assert.deepEqual(dialogs.confirms, [DELETE_CONFIRM, DELETE_CONFIRM])
  assert.equal(fake.sentOf("delete_room").length, 0)
  assert.equal(fake.sentOf("leave_room").length, 0)
  assert.equal(useMatchingStore.getState().isInRoom, true)
})

test("HBB-3 확인 창 확인 → 기존 방 삭제 흐름 (delete_room 보내고 방 목록으로)", async () => {
  const { fake, dialogs, router, path } = await setupPage()
  fake.answer("delete_room", { ok: true })
  await pressBrowserBack(router)
  assert.deepEqual(dialogs.confirms, [DELETE_CONFIRM])
  assert.equal(fake.sentOf("delete_room").length, 1)
  await act(async () => { await flush(10) })
  assert.equal(path(), "/multiplay")
  assert.equal(useMatchingStore.getState().isInRoom, false)
})

test("HBB-4 확인 창이 떠 있는 동안 또 뒤로 가기 → 창은 하나 그대로, 그 창에 취소하면 다음 뒤로 가기에 다시 뜸", async () => {
  const { fake, router, path } = await setupPage()
  const opened = holdConfirms()
  await pressBrowserBack(router)
  await pressBrowserBack(router)
  await pressBrowserBack(router)
  assert.equal(path(), "/game-matching")
  assert.equal(opened.length, 1, "확인 창이 겹쳐 또 열림")
  await act(async () => { opened[0].resolve(false); await flush(10) })
  assert.equal(fake.sentOf("delete_room").length, 0)
  await pressBrowserBack(router)
  assert.equal(opened.length, 2)
  assert.equal(opened[1].message, DELETE_CONFIRM)
  assert.equal(path(), "/game-matching")
})

test("HBB-5 앱 안 «뒤로»로 띄운 확인 창이 떠 있을 때 브라우저 뒤로 가기 → 창 하나 그대로", async () => {
  const { router, page, path } = await setupPage()
  const opened = holdConfirms()
  await act(async () => { page.current.handleBack(); await flush() })
  await pressBrowserBack(router)
  assert.equal(path(), "/game-matching")
  assert.equal(opened.length, 1)
})

test("HBB-5b 다른 확인 창(추방 확인 등)이 떠 있을 때 브라우저 뒤로 가기 → 삭제 창으로 덮지 않음, 그 창 답이 그대로 옴", async () => {
  const { router, path } = await setupPage()
  const opened = holdConfirms()
  const { appConfirm } = await import("../../src/shared/utils/appConfirm.js")
  const other = appConfirm("다른 확인")
  await pressBrowserBack(router)
  assert.equal(path(), "/game-matching")
  assert.deepEqual(opened.map((o) => o.message), ["다른 확인"])
  await act(async () => { opened[0].resolve(true); await flush() })
  assert.equal(await other, true)
  // 답한 뒤엔 다시 뒤로 가기가 삭제 확인 창을 띄움
  await pressBrowserBack(router)
  assert.equal(opened.at(-1).message, DELETE_CONFIRM)
})

test("HBB-6 방장이 연결 끊긴 채 브라우저 뒤로 가기 → 앱 안 «뒤로»처럼 알림·확인 없이 방 목록으로 (delete_room 안 보냄)", async () => {
  const { fake, dialogs, router, path } = await setupPage()
  fake.connected = false
  await pressBrowserBack(router)
  assert.deepEqual(dialogs.alerts, [])
  assert.deepEqual(dialogs.confirms, [])
  assert.equal(fake.sentOf("delete_room").length, 0)
  assert.equal(path(), "/multiplay")
  assert.equal(useMatchingStore.getState().isInRoom, false)
})

// 2026-12-18 사용자 결정으로 바뀜: 손님도 막고 앱 안 «뒤로»처럼 나감 (예전 기대 = 막지 않고 /game-setup, 자세한 것은 guest-browser-back.test.js)
test("HBB-7 손님 + 브라우저 뒤로 가기 → 확인 창 없이 앱 안 «뒤로»처럼 leave_room·방 목록 (삭제 확인 창 아님)", async () => {
  const { fake, dialogs, router, path } = await setupPage({ me: "guest-1" })
  await pressBrowserBack(router)
  assert.equal(path(), "/multiplay")
  assert.deepEqual(dialogs.confirms, [])
  assert.equal(fake.sentOf("leave_room").length, 1)
  assert.equal(fake.sentOf("delete_room").length, 0)
})

test("HBB-8 방장 «뒤로»·방 삭제 함수는 막기가 붙어도 다시 그릴 때 같은 함수 (무한 다시 그리기 막음)", async () => {
  const { page } = await setupPage()
  const first = page.current
  await act(async () => { useMatchingStore.getState().setPlayerReady?.("guest-1", true) ; await flush() })
  assert.equal(page.current.handleBack, first.handleBack)
  assert.equal(page.current.deleteRoom, first.deleteRoom)
})

// 훅만 따로: 판이 막 시작됨·방장 아님
async function mountHook(props) {
  const calls = []
  function Probe() {
    useMatchingBrowserBack({ ...props, onBack: () => calls.push("back") })
    return null
  }
  const router = createMemoryRouter(
    [{ path: "/game-matching", element: h(Probe) }, { path: "*", element: null }],
    { initialEntries: ["/game-setup", "/game-matching"], initialIndex: 1 },
  )
  render(h(RouterProvider, { router }))
  await act(async () => { await flush() })
  return { calls, router }
}

test("HBB-9 판이 막 시작된 순간 방장 뒤로 가기 → 대기방에 머물고 확인 창 안 띄움 (인게임 이동에 맡김)", async () => {
  const { calls, router } = await mountHook({ isHost: true, isInGame: true })
  await pressBrowserBack(router)
  assert.equal(router.state.location.pathname, "/game-matching")
  assert.deepEqual(calls, [])
})

test("HBB-10 방이 이미 사라져 방장 아님 → 막지 않음", async () => {
  const { calls, router } = await mountHook({ isHost: false, isInGame: false })
  await pressBrowserBack(router)
  assert.equal(router.state.location.pathname, "/game-setup")
  assert.deepEqual(calls, [])
})

test("HBB-11 막기 판단: 뒤로만 막고 앞으로 가기·밀어 넣기·바꿔 넣기·방 밖(방장·손님 둘 다 아님)은 안 막음", () => {
  assert.equal(shouldBlockMatchingPop({ historyAction: "POP", isHost: true, currentIdx: 3, nextIdx: 2 }), true)
  assert.equal(shouldBlockMatchingPop({ historyAction: "POP", isHost: true, currentIdx: 3, nextIdx: 4 }), false)
  assert.equal(shouldBlockMatchingPop({ historyAction: "POP", isHost: true }), true)
  assert.equal(shouldBlockMatchingPop({ historyAction: "PUSH", isHost: true }), false)
  assert.equal(shouldBlockMatchingPop({ historyAction: "REPLACE", isHost: true }), false)
  assert.equal(shouldBlockMatchingPop({ historyAction: "POP", isHost: false, currentIdx: 3, nextIdx: 2 }), false)
})
