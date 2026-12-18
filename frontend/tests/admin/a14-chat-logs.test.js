// 관리자 채팅 기록 화면 시험: 목록 칸(채널 이름·방/판/보낸 사람 링크·글은 글자로만), 찾기 칸 → 주소, 낱말만이면 안 보냄, 더 보기, 진행 중 판 안내, 한 줄·한 방 지우기는 확인 창 + 사유 뒤에만, 이모티콘 채널
// 목록 A14-F-130~138, 돌리기(frontend): node --experimental-test-module-mocks --test tests/admin/a14-chat-logs.test.js
import test from "node:test"
import assert from "node:assert/strict"
import { h, screen, within, cleanup, openAt, type, press, dialog, bodyText, callsOf, createFakeServer, act, fireEvent, settle } from "./a14-kit.mjs"

const { default: ChatLogsPage } = await import("../../src/admin/domains/chatLogs/pages/ChatLogsPage.jsx")

test.afterEach(() => cleanup())
// 찾기는 주소를 바꿔(화면 전환 중) React가 폼 값을 FormData로 읽음 → 가짜 브라우저(jsdom) 것을 씀 (node 것은 jsdom 폼을 못 읽음)
globalThis.FormData = window.FormData

const PATH = "/admin-api/chat-logs"
const GAME = "a14f0000-0000-4000-8000-00000000c0de"
const ROOM = "a14f0000-0000-4000-8000-0000000000r1"
const lineOf = (id, over = {}) => ({
  id, scope: "GAME", roomId: ROOM, roomCode: "ABC234", gameId: GAME, channel: "JOKER", dayIndex: 2, phase: "NIGHT",
  sender: { uuid: "a14f0000-0000-4000-8000-0000000000aa", nickname: `가면${id}` }, text: `말 ${id}`, sentAt: "2026-12-16T12:00:00.000Z", ...over,
})

// 화면 열기: 주소(entry)·그 주소 답
async function openPage(entry = "/chat-logs", answer = { ok: true, items: [], nextBefore: null }) {
  const server = createFakeServer()
  const query = entry.split("?")[1] ?? ""
  server.answer(`GET ${PATH}${query ? `?${query}` : ""}`, 200, answer)
  await openAt(entry, h(ChatLogsPage))
  return server
}
const rows = () => [...document.querySelectorAll("tbody tr")]
const field = (label) => screen.getByLabelText(label)

test("A14-F-130 목록: 채널 이름·방 코드(그 방 기록 링크)·판 링크·보낸 사람(그 사람 기록 링크), 말에 든 태그는 글자 그대로", async () => {
  await openPage("/chat-logs", { ok: true, items: [lineOf(7, { text: "<b>굵게</b><img src=x onerror=alert(1)>" }), lineOf(6, { scope: "ROOM", gameId: null, channel: "ROOM", dayIndex: null })], nextBefore: null })
  const [first, second] = rows()
  assert.match(first.textContent, /광대 채널/)
  assert.equal(within(first).getByRole("link", { name: "ABC234" }).getAttribute("href"), `/chat-logs?roomId=${ROOM}`)
  assert.equal(within(first).getByRole("link", { name: "판 2일째" }).getAttribute("href"), `/games/${GAME}`)
  assert.equal(within(first).getByRole("link", { name: "가면7" }).getAttribute("href"), "/chat-logs?userUuid=a14f0000-0000-4000-8000-0000000000aa")
  assert.match(first.textContent, /<b>굵게<\/b><img src=x onerror=alert\(1\)>/)
  assert.equal(first.querySelector("b"), null, "태그가 HTML로 들어감")
  assert.equal(first.querySelector("img"), null, "그림 태그가 HTML로 들어감")
  assert.match(second.textContent, /대기방/)
  assert.equal(within(second).queryByRole("link", { name: /판/ }), null, "대기방 줄엔 판 링크 없음")
})

test("A14-F-131 판 번호·채널·낱말 넣고 찾기 → 그 칸만 주소로 보냄 (빈 칸 뺌)", async () => {
  const server = await openPage()
  const expected = new URLSearchParams({ gameId: GAME, channel: "JOKER", q: "밤 말" }).toString()
  server.answer(`GET ${PATH}?${expected}`, 200, { ok: true, items: [lineOf(1)], nextBefore: null })
  await type(field("판 번호"), ` ${GAME} `)
  await act(async () => { fireEvent.change(field("채널"), { target: { value: "JOKER" } }) })
  await type(field("낱말"), " 밤 말 ")
  await press(screen.getByRole("button", { name: "찾기" }))
  assert.equal(callsOf(server, "GET", `${PATH}?${expected}`).length, 1)
  assert.equal(rows().length, 1)
})

test("A14-F-132 낱말만 넣고 찾기 → 낱말 칸 옆 안내, 서버로 안 보냄", async () => {
  const server = await openPage()
  const before = server.calls.length
  await type(field("낱말"), "욕")
  await press(screen.getByRole("button", { name: "찾기" }))
  assert.match(bodyText(), /낱말은 방 코드·판 번호·회원 UUID·날짜 중 하나와 같이 찾아요/)
  assert.equal(field("낱말").getAttribute("aria-invalid"), "true")
  assert.equal(server.calls.length, before)
})

test("A14-F-133 더 보기 → before=마지막 id로 이어 붙임, 끝이면 단추 없어짐", async () => {
  const server = await openPage("/chat-logs?userUuid=a14f0000-0000-4000-8000-0000000000aa", { ok: true, items: [lineOf(9), lineOf(8)], nextBefore: 8 })
  server.answer(`GET ${PATH}?userUuid=a14f0000-0000-4000-8000-0000000000aa&before=8`, 200, { ok: true, items: [lineOf(5)], nextBefore: null })
  await press(screen.getByRole("button", { name: "더 보기" }))
  assert.deepEqual(rows().map((tr) => /가면(\d+)/.exec(tr.textContent)[1]), ["9", "8", "5"])
  assert.equal(screen.queryByRole("button", { name: "더 보기" }), null)
})

test("A14-F-134 진행 중 판(gameEnded false) → 아직 못 본다는 안내 + 빈 목록 글", async () => {
  await openPage(`/chat-logs?gameId=${GAME}`, { ok: true, items: [], nextBefore: null, gameEnded: false })
  assert.match(bodyText(), /진행 중인 판이라 채팅을 아직 볼 수 없어요/)
  assert.match(bodyText(), /찾은 채팅이 없어요/)
})

test("A14-F-135 한 줄 지우기: 확인 창(보낸 사람·되돌릴 수 없음) → 사유 비면 버튼 꺼짐·공백만도 꺼짐 → 사유와 함께 DELETE, 그 줄만 사라짐 / 취소면 안 보냄", async () => {
  const server = await openPage("/chat-logs", { ok: true, items: [lineOf(7), lineOf(6)], nextBefore: null })
  server.answer(`DELETE ${PATH}/7`, 200, { ok: true, deleted: 1 })
  await press(screen.getByRole("button", { name: "가면7 말 지우기" }))
  assert.match(dialog().textContent, /가면7/)
  assert.match(dialog().textContent, /되돌릴 수 없어요/)
  await press(within(dialog()).getByRole("button", { name: "취소" }))
  assert.equal(callsOf(server, "DELETE", `${PATH}/7`).length, 0)

  await press(screen.getByRole("button", { name: "가면7 말 지우기" }))
  const confirm = within(dialog()).getByRole("button", { name: "지우기" })
  assert.equal(confirm.disabled, true, "사유 비면 못 지움")
  assert.match(dialog().textContent, /사유: 아직 비어 있어요/)
  await type(within(dialog()).getByLabelText(/사유/), "   ")
  assert.equal(confirm.disabled, true, "공백만이면 못 지움")
  await press(confirm)
  assert.equal(callsOf(server, "DELETE", `${PATH}/7`).length, 0)
  await type(within(dialog()).getByLabelText(/사유/), " 개인정보 ")
  assert.equal(confirm.disabled, false)
  assert.match(dialog().textContent, /사유: 개인정보/)
  await press(confirm)
  const [call] = callsOf(server, "DELETE", `${PATH}/7`)
  assert.deepEqual(JSON.parse(call.body), { reason: "개인정보" })
  assert.equal(dialog(), null)
  assert.deepEqual(rows().map((tr) => /가면(\d+)/.exec(tr.textContent)[1]), ["6"])
  assert.match(bodyText(), /말 한 줄을 지웠어요/)
})

test("A14-F-136 방 기록으로 열면 '이 방 기록 모두 지우기' → 확인 창(방 코드) → 사유 넣어야 DELETE /rooms/:roomId(몸에 사유) → 다시 불러옴", async () => {
  const server = await openPage(`/chat-logs?roomId=${ROOM}`, { ok: true, items: [lineOf(3)], nextBefore: null })
  server.answer(`DELETE ${PATH}/rooms/${ROOM}`, 200, { ok: true, deleted: 4 })
  assert.match(bodyText(), /방 ABC234의 기록만 보고 있어요/)
  const before = callsOf(server, "GET", `${PATH}?roomId=${ROOM}`).length
  await press(screen.getByRole("button", { name: "이 방 기록 모두 지우기" }))
  assert.match(dialog().textContent, /ABC234/)
  assert.equal(within(dialog()).getByRole("button", { name: "모두 지우기" }).disabled, true, "사유 비면 못 지움")
  await type(within(dialog()).getByLabelText(/사유/), "신고 처리 끝")
  await press(within(dialog()).getByRole("button", { name: "모두 지우기" }))
  const [call] = callsOf(server, "DELETE", `${PATH}/rooms/${ROOM}`)
  assert.deepEqual(JSON.parse(call.body), { reason: "신고 처리 끝" })
  await settle()
  assert.match(bodyText(), /이 방 채팅 기록 4줄을 지웠어요/)
  assert.equal(callsOf(server, "GET", `${PATH}?roomId=${ROOM}`).length, before + 1)
})

test("A14-F-137 방 기록이 아닌 목록엔 '이 방 기록 모두 지우기' 단추 없음, 지우기 실패는 확인 창 안에 글", async () => {
  const server = await openPage("/chat-logs", { ok: true, items: [lineOf(7)], nextBefore: null })
  assert.equal(screen.queryByRole("button", { name: "이 방 기록 모두 지우기" }), null)
  server.answer(`DELETE ${PATH}/7`, 404, { ok: false, code: "CHAT_LOG_NOT_FOUND", message: "그 채팅 기록을 찾지 못했어요. 이미 지웠거나 진행 중인 판일 수 있어요." })
  await press(screen.getByRole("button", { name: "가면7 말 지우기" }))
  await type(within(dialog()).getByLabelText(/사유/), "개인정보")
  await press(within(dialog()).getByRole("button", { name: "지우기" }))
  assert.match(dialog().textContent, /찾지 못했어요/)
  assert.equal(rows().length, 1)
})

test("A14-F-138 이모티콘 줄: 채널 칸에 '이모티콘', 채널 고르기에 '이모티콘'(EMOJI) 있음", async () => {
  await openPage("/chat-logs", { ok: true, items: [lineOf(9, { channel: "EMOJI", phase: "DAY", text: "emo-smile" })], nextBefore: null })
  assert.match(rows()[0].textContent, /이모티콘/)
  assert.match(rows()[0].textContent, /emo-smile/)
  const option = [...field("채널").querySelectorAll("option")].find((each) => each.value === "EMOJI")
  assert.equal(option?.textContent, "이모티콘")
})
