// 대기방 채팅 화면 시험 (PC 클로즈업): 지금 방 말만 받음·같은 말 한 줄·태그 글은 글자로, 보낼 때 방·글만 실음, 실패 글, 남의 말 신고(대상 uuid 안 보냄)·신고됨·신고 창 글(방, 판 신고 창은 그대로), 방 바뀌면 옛 말·옛 답 버림
// 번호 A01-F-801~, 돌리기: node --experimental-test-module-mocks --test tests/a01-room/room-chat.test.js
import test from "node:test"
import assert from "node:assert/strict"
import "../helpers/domSetup.mjs"

const React = await import("react")
const { render, screen, fireEvent, cleanup, act, within } = await import("@testing-library/react")
const { MotionGlobalConfig } = await import("framer-motion")
const { useMatchingStore } = await import("../../src/domains/game/matching/store/matchingStore.js")
const { useMatchingRoomChatPanel } = await import("../../src/domains/game/matching/hooks/useMatchingRoomChatPanel.js")
const { default: InGameChatCloseupOverlay } = await import("../../src/domains/game/ingame/components/chat/InGameChatCloseupOverlay.jsx")
const { MatchingRoomPlayerSessionProvider } = await import("../../src/domains/game/matching/components/chat/MatchingRoomPlayerSessionProvider.jsx")
const { default: ReportDialog } = await import("../../src/domains/report/components/ReportDialog.jsx")
const { useReportDialog } = await import("../../src/domains/report/hooks/useReportDialog.js")
const { useFakeSocket, signIn, resetAll, roomOf, flush, HOLD } = await import("./a01b-helpers.mjs")

MotionGlobalConfig.skipAnimations = true
const h = React.createElement
test.afterEach(() => {
  cleanup()
  resetAll()
  try { window.sessionStorage.removeItem("mmc:matching:room-chat") } catch { /* 막힌 저장소 */ }
})

// 서버처럼 uuid 모양 (신고 단추는 uuid일 때만)
const ROOM = "6f1c2d3e-0000-4000-8000-0000000a0801"
const NEXT_ROOM = "6f1c2d3e-0000-4000-8000-0000000a0802"
const ME = "a1b2c3d4-0000-4000-8000-000000000001"
const YOU = "a1b2c3d4-0000-4000-8000-000000000002"
const msgId = (n) => `9e000000-0000-4000-8000-${String(n).padStart(12, "0")}`
const line = (n, { from = YOU, nickname = "사람2", text = `말${n}`, roomId = ROOM } = {}) =>
  ({ roomId, messageId: msgId(n), senderUuid: from, nickname, text, sentAt: 1_800_000_000_000 + n })

// 대기방 페이지가 쓰는 그대로: 채팅 여는 단추 + 클로즈업 + 신고 창
function Harness() {
  const chat = useMatchingRoomChatPanel()
  return h(React.Fragment, null,
    h("button", { type: "button", onClick: chat.toggleCloseup }, "채팅 열기"),
    h(MatchingRoomPlayerSessionProvider, null, h(InGameChatCloseupOverlay, chat.closeupProps)),
    h(ReportDialog, { dialog: chat.report }))
}

async function openRoom(answers = {}) {
  signIn(ME, "사람1")
  const socket = useFakeSocket()
  for (const [event, value] of Object.entries(answers)) socket.answer(event, value)
  useMatchingStore.getState().setRoom(roomOf({ n: 2, uuids: [ME, YOU], roomId: ROOM }))
  render(h(Harness))
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "채팅 열기" })) })
  return socket
}
const hear = async (socket, payload) => { await act(async () => { socket.serverSays("room_chat_message_received", payload) }) }
const rows = () => [...document.querySelectorAll('[aria-label="채팅 내역"] li:not([aria-hidden])')].map((li) => li.textContent)
// 채팅 창이 닫혀 있으면 엶 (여는 단추는 열고 닫기 둘 다)
async function showChat() {
  if (screen.queryByRole("dialog", { name: "채팅 클로즈업" })) return
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "채팅 열기" })) })
}
async function typeAndSend(text) {
  await act(async () => { fireEvent.change(screen.getByRole("textbox", { name: "채팅 입력" }), { target: { value: text } }) })
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "채팅 보내기" })); await flush(10) })
}

test("A01-F-801 받은 말: 지금 방 말만 붙고 같은 id 두 번이면 한 줄, 태그 글은 글자 그대로 (그림 요소 안 생김)", async () => {
  const socket = await openRoom()
  await hear(socket, line(1, { text: '<img src="x" onerror="window.__hacked=1">' }))
  await hear(socket, line(1, { text: '<img src="x" onerror="window.__hacked=1">' }))
  await hear(socket, line(2, { roomId: NEXT_ROOM, text: "다른 방 말" }))
  await hear(socket, { roomId: ROOM, messageId: msgId(3), text: "보낸 사람 없음", sentAt: 1 })
  assert.equal(rows().length, 1)
  assert.ok(rows()[0].includes('<img src="x" onerror="window.__hacked=1">'))
  assert.equal(document.querySelector('[aria-label="채팅 내역"] img'), null)
  assert.equal(window.__hacked, undefined)
})

test("A01-F-802 보내기: 방 id·다듬은 글만 실음(내 uuid·이름 안 실음), 답 오면 한 줄 + 입력 비움, 뒤따른 방송 같은 id는 안 늘어남", async () => {
  const socket = await openRoom({ submit_room_chat_message: ({ text }) => ({ ok: true, message: line(5, { from: ME, nickname: "사람1", text }) }) })
  await typeAndSend("  안녕  ")
  assert.deepEqual(socket.sentOf("submit_room_chat_message"), [{ roomId: ROOM, text: "안녕" }])
  assert.equal(screen.getByRole("textbox", { name: "채팅 입력" }).value, "")
  await hear(socket, line(5, { from: ME, nickname: "사람1", text: "안녕" }))
  assert.equal(rows().length, 1)
  // 내 말엔 신고 단추 없음
  assert.equal(screen.queryAllByTestId("chat-report-button").length, 0)
})

test("A01-F-803 보내기 실패: 서버 RATE_LIMITED → 너무 빠름 글·입력 그대로, 151자 → 안 보내고 150자 글, 빈 글 → 안 보냄·글 없음, 답 없음 → 응답 없음 글", async () => {
  let reply = { ok: false, code: "RATE_LIMITED" }
  const socket = await openRoom({ submit_room_chat_message: () => reply })
  await typeAndSend("빨리빨리")
  assert.match(screen.getByRole("alert").textContent, /너무 빨리/)
  assert.equal(screen.getByRole("textbox", { name: "채팅 입력" }).value, "빨리빨리")

  await typeAndSend("가".repeat(151))
  assert.match(screen.getByRole("alert").textContent, /150자/)
  await typeAndSend("   ")
  assert.equal(screen.queryByRole("alert"), null)
  assert.equal(socket.sentOf("submit_room_chat_message").length, 1)

  // 답 기다리다 시간 초과 (socket.io가 내는 거절 그대로)
  reply = Promise.reject(new Error("operation has timed out"))
  reply.catch(() => {})
  await typeAndSend("늦은 말")
  assert.match(screen.getByRole("alert").textContent, /응답하지 않습니다/)
  assert.equal(rows().length, 0)
})

test("A01-F-804 신고: 남의 말 \"신고\" → 채팅 창 닫히고 신고 창(대상 이름), 보낸 값은 방·메시지 id·사유뿐 → 접수 글, 다시 열면 그 사람 말 전부 \"신고됨\" 잠김", async () => {
  const socket = await openRoom({ report_room_chat_message: { ok: true, reportId: 7 } })
  await hear(socket, line(1, { text: "나쁜 말" }))
  await hear(socket, line(2, { text: "또 나쁜 말" }))
  const buttons = screen.getAllByRole("button", { name: "사람2 말 신고" })
  assert.equal(buttons.length, 2)
  await act(async () => { fireEvent.click(buttons[1]) })
  assert.equal(screen.queryByRole("dialog", { name: "채팅 클로즈업" }), null)
  const dialog = screen.getByRole("dialog", { name: "플레이어 신고" })
  assert.equal(within(dialog).getByTestId("report-target").textContent, "사람2")
  await act(async () => { fireEvent.click(within(dialog).getByRole("radio", { name: "욕설" })) })
  await act(async () => { fireEvent.click(within(dialog).getByTestId("report-submit")); await flush(10) })
  assert.deepEqual(socket.sentOf("report_room_chat_message"), [{ roomId: ROOM, messageId: msgId(2), reasonCode: "ABUSE" }])
  assert.match(within(dialog).getByTestId("report-message").textContent, /접수/)

  await act(async () => { fireEvent.click(within(dialog).getByTestId("report-cancel")) })
  await showChat()
  const done = screen.getAllByRole("button", { name: "사람2 말 신고됨" })
  assert.equal(done.length, 2)
  assert.ok(done.every((button) => button.disabled))
})

test("A01-F-805 신고 거절: DUPLICATE_REPORT → 이미 신고 글 + 신고됨, 밀려난 말(MESSAGE_NOT_FOUND) → 못 보냄 글", async () => {
  const socket = await openRoom({ report_room_chat_message: (payload, count) => ({ ok: false, code: count === 1 ? "MESSAGE_NOT_FOUND" : "DUPLICATE_REPORT" }) })
  await hear(socket, line(1))
  const reportOnce = async () => {
    await showChat()
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "사람2 말 신고" })) })
    const dialog = screen.getByRole("dialog", { name: "플레이어 신고" })
    await act(async () => { fireEvent.click(within(dialog).getByRole("radio", { name: "비매너" })) })
    await act(async () => { fireEvent.click(within(dialog).getByTestId("report-submit")); await flush(10) })
    const text = within(dialog).getByTestId("report-message").textContent
    await act(async () => { fireEvent.click(within(dialog).getByTestId("report-cancel")) })
    return text
  }
  assert.match(await reportOnce(), /보내지 못했습니다/)
  assert.match(await reportOnce(), /이미/)
  await showChat()
  assert.ok(screen.getByRole("button", { name: "사람2 말 신고됨" }).disabled)
})

test("A01-F-809 새로고침: 탭 저장소에 둔 말이 다시 붙음", async () => {
  const socket = await openRoom()
  await hear(socket, line(1, { text: "새로고침 전 말" }))
  assert.equal(rows().length, 1)
  cleanup()

  render(h(Harness))
  useMatchingStore.getState().setRoom(roomOf({ n: 2, uuids: [ME, YOU], roomId: ROOM }))
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "채팅 열기" })) })
  assert.equal(rows().length, 1)
  assert.ok(rows()[0].includes("새로고침 전 말"))
})

test("A01-F-806 방이 바뀜(판 끝나고 새 방): 옛 방 말 사라짐, 옛 방에서 보낸 말의 늦은 답·옛 방 방송은 새 방 목록을 안 건드림", async () => {
  const socket = await openRoom({ submit_room_chat_message: HOLD })
  await hear(socket, line(1, { text: "옛 방 말" }))
  await typeAndSend("보내는 중 방 바뀜")
  await act(async () => { useMatchingStore.getState().setRoom(roomOf({ n: 2, uuids: [ME, YOU], roomId: NEXT_ROOM })) })
  await showChat()
  assert.equal(rows().length, 0)
  await hear(socket, line(3, { roomId: NEXT_ROOM, text: "새 방 말" }))
  await act(async () => { socket.release("submit_room_chat_message", { ok: true, message: line(9, { from: ME, text: "보내는 중 방 바뀜" }) }); await flush(10) })
  await hear(socket, line(2, { text: "옛 방 늦은 방송" }))
  assert.equal(rows().length, 1)
  assert.ok(rows()[0].includes("새 방 말"))
})

// 12-12 실제로 써 보기: 같은 계정 새 탭에 밀려 소켓이 끊긴 탭에서 보내기를 누르면 아무 일 없음(안내 없음)
test("A01-F-807 소켓 끊긴 채 보내기(새 탭에 밀림) → 끊김 글·입력 그대로·안 보냄, 다시 붙으면 같은 글 보내짐", async () => {
  const socket = await openRoom({ submit_room_chat_message: ({ text }) => ({ ok: true, message: line(7, { from: ME, nickname: "사람1", text }) }) })
  socket.connected = false
  await typeAndSend("끊긴 뒤 말")
  assert.match(screen.getByRole("alert").textContent, /연결이 끊겼습니다/)
  assert.equal(screen.getByRole("textbox", { name: "채팅 입력" }).value, "끊긴 뒤 말")
  assert.equal(socket.sentOf("submit_room_chat_message").length, 0)
  // 빈 글은 끊겨도 지금처럼 조용히 막음
  await typeAndSend("   ")
  assert.equal(screen.queryByRole("alert"), null)

  socket.connected = true
  await typeAndSend("끊긴 뒤 말")
  assert.deepEqual(socket.sentOf("submit_room_chat_message"), [{ roomId: ROOM, text: "끊긴 뒤 말" }])
  assert.equal(screen.queryByRole("alert"), null)
  assert.equal(screen.getByRole("textbox", { name: "채팅 입력" }).value, "")
})

// 12-13 대기방은 판이 아님: 대기방 신고 창 안내·중복 글에 "판"이 나오던 것 → "방"
// 인게임·결과 신고 창(copy 없이 여는 useReportDialog = useGameReport)은 글 그대로
function GameReportHarness({ submit }) {
  const report = useReportDialog({ gameId: GAME, selfUuid: ME, submit })
  return h(React.Fragment, null,
    h("button", { type: "button", onClick: () => report.open({ uuid: YOU, nickname: "사람2" }) }, "판 신고 열기"),
    h(ReportDialog, { dialog: report }))
}
const GAME = "6f1c2d3e-0000-4000-8000-0000000a0899"

test("A01-F-808 대기방 신고 창 글: 안내·서버 DUPLICATE 글에 \"판\" 없음(방 글), 같은 창 부품을 쓰는 판 신고 창 글은 그대로", async () => {
  const socket = await openRoom({ report_room_chat_message: { ok: false, code: "DUPLICATE_REPORT", message: "이미 신고한 대상입니다." } })
  await hear(socket, line(1, { text: "판 얘기 하는 말" }))
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "사람2 말 신고" })) })
  const roomDialog = screen.getByRole("dialog", { name: "플레이어 신고" })
  const roomSubtitle = within(roomDialog).getByText(/채팅 기록/).textContent
  assert.equal(roomSubtitle, "신고 사유를 골라 주세요. 이 방의 채팅 기록이 함께 보내집니다.")
  await act(async () => { fireEvent.click(within(roomDialog).getByRole("radio", { name: "욕설" })) })
  await act(async () => { fireEvent.click(within(roomDialog).getByTestId("report-submit")); await flush(10) })
  const roomDuplicate = within(roomDialog).getByTestId("report-message").textContent
  assert.equal(roomDuplicate, "이미 이 방에서 신고한 플레이어입니다.")
  assert.doesNotMatch(roomSubtitle + roomDuplicate, /판/)
  cleanup()

  // 판 신고 창: 같은 ReportDialog, copy 없이 → 판 글 그대로
  render(h(GameReportHarness, { submit: async () => { throw Object.assign(new Error("dup"), { code: "DUPLICATE_REPORT" }) } }))
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "판 신고 열기" })) })
  const gameDialog = screen.getByRole("dialog", { name: "플레이어 신고" })
  assert.equal(within(gameDialog).getByText(/채팅 기록/).textContent, "신고 사유를 골라 주세요. 같이 한 판의 채팅 기록이 함께 보내집니다.")
  await act(async () => { fireEvent.click(within(gameDialog).getByRole("radio", { name: "욕설" })) })
  await act(async () => { fireEvent.click(within(gameDialog).getByTestId("report-submit")); await flush(10) })
  assert.equal(within(gameDialog).getByTestId("report-message").textContent, "이미 이 판에서 신고한 플레이어입니다.")
})
