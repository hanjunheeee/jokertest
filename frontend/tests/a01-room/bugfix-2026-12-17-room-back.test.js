// 대기방 버그 다시 일으키기 시험 (버그 조사 2026-12-17 낮음-1·2)
// 낮음-1 방장이 연결 끊긴 채 "뒤로" → 방을 못 나감, 낮음-2 방을 나갔다 같은 방에 다시 들어오면 나가기 전 말이 되살아남
// 돌리기: node --experimental-test-module-mocks --test tests/a01-room/bugfix-2026-12-17-room-back.test.js
import test from "node:test"
import assert from "node:assert/strict"
import { dom } from "../helpers/domSetup.mjs"

const React = await import("react")
const { renderHook, act, cleanup } = await import("@testing-library/react")
const { MemoryRouter, useLocation } = await import("react-router-dom")
const { useMatchingPage } = await import("../../src/domains/game/matching/hooks/useMatchingPage.js")
const { useMatchingRoomChatPanel } = await import("../../src/domains/game/matching/hooks/useMatchingRoomChatPanel.js")
const { useMatchingStore } = await import("../../src/domains/game/matching/store/matchingStore.js")
const { useFakeSocket, signIn, resetAll, roomOf, installDialogs, installFakeFetch, flush } = await import("./a01b-helpers.mjs")
const { setAppConfirmHandler } = await import("../../src/shared/utils/appConfirm.js")

const h = React.createElement
const CHAT_KEY = "mmc:matching:room-chat"
test.afterEach(() => {
  cleanup()
  resetAll()
  setAppConfirmHandler(null)
  try { window.sessionStorage.removeItem(CHAT_KEY) } catch { /* 막힌 저장소 */ }
})

// 대기방 화면 훅 그리기 (방 확인 답은 바로 줌), 지금 주소는 where.path
async function setupPage({ me = "host" } = {}) {
  signIn(me)
  const dialogs = installDialogs(dom)
  installFakeFetch()
  const fake = useFakeSocket()
  const room = roomOf({ n: 5, max: 6 })
  fake.answer("get_current_room", { ok: true, room })
  useMatchingStore.getState().setRoom(room)
  const where = { path: null }
  function Where() { where.path = useLocation().pathname; return null }
  const wrapper = ({ children }) => h(MemoryRouter, { initialEntries: ["/game-matching"] }, h(Where), children)
  const view = renderHook(() => useMatchingPage(), { wrapper })
  await act(async () => { await flush() })
  return { fake, view, dialogs, where }
}

test("BUG-1217-L1 방장이 연결 끊긴 채 \"뒤로\" → 알림 없이 /multiplay (예전 나가기 길), delete_room 안 보냄", async () => {
  const { fake, view, dialogs, where } = await setupPage()
  assert.equal(view.result.current.isHost, true)
  fake.connected = false
  await act(async () => { view.result.current.handleBack(); await flush() })
  assert.deepEqual(dialogs.alerts, [])
  assert.deepEqual(dialogs.confirms, [])
  assert.equal(fake.sentOf("delete_room").length, 0)
  assert.equal(where.path, "/multiplay")
  assert.equal(useMatchingStore.getState().isInRoom, false)
})

test("BUG-1217-L1b 방장이 연결된 채 \"뒤로\" → 그대로 방 삭제 확인 창 (A01-F-746 동작 유지)", async () => {
  const { fake, view, dialogs } = await setupPage()
  fake.answer("delete_room", { ok: true })
  await act(async () => { view.result.current.handleBack(); await flush() })
  assert.deepEqual(dialogs.confirms, ["방을 삭제하면 모든 참가자가 나가게 됩니다.\n삭제하시겠습니까?"])
  assert.equal(fake.sentOf("delete_room").length, 1)
})

// 서버처럼 uuid 모양
const ROOM = "6f1c2d3e-0000-4000-8000-0000000b1217"
const ME = "a1b2c3d4-0000-4000-8000-000000001217"
const YOU = "a1b2c3d4-0000-4000-8000-000000002217"
const chatLine = (n, text) => ({
  roomId: ROOM, messageId: `9e000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
  senderUuid: YOU, nickname: "사람2", text, sentAt: 1_800_000_000_000 + n,
})

test("BUG-1217-L2 방을 나갔다 같은 방에 다시 들어옴 → 나가기 전 말이 안 되살아남 (새로고침 기억은 나가면 지움)", async () => {
  signIn(ME, "사람1")
  const socket = useFakeSocket()
  const room = () => roomOf({ n: 2, uuids: [ME, YOU], roomId: ROOM })
  useMatchingStore.getState().setRoom(room())
  const view = renderHook(() => useMatchingRoomChatPanel())
  await act(async () => { socket.serverSays("room_chat_message_received", chatLine(1, "나가기 전 말")) })
  assert.equal(view.result.current.closeupProps.messages.length, 1)

  // 뒤로 → 방 비움
  await act(async () => { useMatchingStore.getState().clearRoom() })
  assert.equal(view.result.current.closeupProps.messages.length, 0)

  // 같은 방(같은 회차)에 다시 들어옴
  await act(async () => { useMatchingStore.getState().setRoom(room()) })
  assert.deepEqual(view.result.current.closeupProps.messages.map((m) => m.text), [])
})

test("BUG-1217-L2b 방에 있는 채로 다시 그림(새로고침) → 말이 그대로 되살아남 (A01-F-809 동작 유지)", async () => {
  signIn(ME, "사람1")
  const socket = useFakeSocket()
  useMatchingStore.getState().setRoom(roomOf({ n: 2, uuids: [ME, YOU], roomId: ROOM }))
  const first = renderHook(() => useMatchingRoomChatPanel())
  await act(async () => { socket.serverSays("room_chat_message_received", chatLine(1, "새로고침 전 말")) })
  first.unmount()
  const second = renderHook(() => useMatchingRoomChatPanel())
  await act(async () => { await flush() })
  assert.deepEqual(second.result.current.closeupProps.messages.map((m) => m.text), ["새로고침 전 말"])
})
