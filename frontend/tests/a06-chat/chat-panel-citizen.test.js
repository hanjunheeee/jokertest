// 밤 시민 채팅 칸·크게 보기 창 시험(jsdom, 인게임 화면 전체) — 밤 산 시민은 입력 닫힘, 낮에 쓴 글은 밤에도 보임
// 목록 A06-판중-채팅.md 화면 PC 번호 A06-F-104~112, A06-F-194~196
import test from "node:test"
import assert from "node:assert/strict"
import { openTable, resetTable } from "./a06Kit.mjs"

const { NIGHT_CITIZEN_CHAT_CLOSED_TEXT } = await import(
  "../../src/domains/game/ingame/utils/inGameChatChannel.js"
)

test.afterEach(resetTable)

const anyInput = () => document.querySelector('textarea[aria-label="채팅 입력"]')
const chatEvents = (t) => t.sentOf("submit_game_chat_message").length + t.sentOf("submit_joker_chat_message").length

// 6명 판: 0번 광대, 5번 의사, 나 = 2번 시민
const citizenTable = (options = {}) =>
  openTable({ n: 6, me: 2, myRole: "CITIZEN", roles: { 0: "JOKER", 5: "DOCTOR" }, view: "page", ...options })

test("A06-F-104 [단위 2] 밤 산 시민 보드 모양: 입력칸·보내기 단추 없음, 그 자리에 까닭 글", async () => {
  const t = await citizenTable({ phase: "NIGHT" })
  assert.equal(t.input("board"), null, "밤 산 시민 입력칸이 있음")
  assert.equal(t.sendButton("board"), null, "밤 산 시민 보내기 단추가 있음")
  assert.ok(t.closedText("board"), "밤 산 시민 까닭 글이 없음")
  assert.ok(t.closedText("board").textContent.includes(NIGHT_CITIZEN_CHAT_CLOSED_TEXT))
})

test("A06-F-105 [단위 2] 밤 산 시민 크게 보기 모양: 입력칸 없음·까닭 글", async () => {
  const t = await citizenTable({ phase: "NIGHT" })
  await t.openCloseup()
  assert.ok(t.closeup(), "크게 보기 창이 안 열림")
  assert.equal(t.input("closeup"), null, "밤 시민 크게 보기 입력칸이 있음")
  assert.ok(t.closedText("closeup"), "크게 보기 까닭 글이 없음")
})

test("A06-F-106 밤 시민 입력칸 aria-label 채팅 입력", async () => {
  const t = await citizenTable({ phase: "DAY" })
  assert.equal(t.input("board")?.getAttribute("aria-label"), "채팅 입력")
})

test("A06-F-107 시민이 다음 낮엔 DAY 채널로 씀: 밤(닫힘) → 낮 시작 알림 → 입력칸 그대로", async () => {
  const t = await citizenTable({ phase: "NIGHT" })
  assert.equal(t.input("board"), null, "밤 입력칸이 있음")
  await t.nextDay()
  assert.ok(t.input("board"), "낮인데 입력칸이 없음")
  assert.equal(t.closedText("board"), null)
})

test("A06-F-108 낮에 크게 보기 열고 쓰던 중 밤이 됨 → 입력칸 사라지고 까닭 글", async () => {
  const t = await citizenTable({ phase: "DAY" })
  await t.openCloseup()
  await t.type("쓰던 중", "closeup")
  await t.toNight()
  assert.equal(anyInput(), null, "밤인데 입력칸이 있음")
  const closed = t.closedText("closeup") ?? t.closedText("board")
  assert.ok(closed, "밤 까닭 글이 없음")
})

test("A06-F-109 [단위 2] 시민 밤에는 채팅 사건 없음", async () => {
  const t = await citizenTable({ phase: "NIGHT" })
  assert.equal(t.input("board"), null)
  assert.equal(chatEvents(t), 0)
})

test("A06-F-110 [단위 2] 8명 판 밤 산 경비원 → 입력칸 있음", async () => {
  const t = await openTable({ n: 8, me: 3, myRole: "GUARD", roles: { 0: "JOKER", 5: "DOCTOR" }, phase: "NIGHT", view: "page" })
  assert.ok(t.input("board"), "경비원 입력칸이 없음")
  assert.equal(t.closedText("board"), null)
})

test("A06-F-111 10명 판 첫 밤(차례 없음) 산 마녀사냥꾼 → 입력칸 있음", async () => {
  const t = await openTable({
    n: 10, me: 4, myRole: "WITCH_HUNTER", roles: { 0: "JOKER", 1: "JOKER", 5: "DOCTOR", 6: "GUARD" }, phase: "NIGHT", view: "page",
  })
  assert.equal(t.state().nightTurnRole, null)
  assert.ok(t.input("board"), "마녀사냥꾼 입력칸이 없음")
  assert.equal(t.closedText("board"), null)
})

test("A06-F-112b 광대가 낮에 쓴 글은 밤에도 시민 화면에 보임", async () => {
  const t = await citizenTable({ phase: "DAY" })
  await t.dayChat(0, "낮에 광대가 씀", { sentAt: 1_000 })
  await t.toNight()
  assert.ok(t.rows("board").some((row) => row.includes("낮에 광대가 씀")), "밤에 낮 채팅이 안 보임")
})

test("A06-F-194 크게 보기 창에서 Enter → 사건 1번, 보드 목록에도 같은 줄 [지금 동작]", async () => {
  const t = await citizenTable({ phase: "DAY" })
  await t.openCloseup()
  await t.type("크게 보며 씀", "closeup")
  await t.enter("closeup")
  assert.deepEqual(t.sentOf("submit_game_chat_message"), [{ gameId: t.gameId, text: "크게 보며 씀" }])
  await t.dayChat(2, "크게 보며 씀")
  assert.equal(t.rows("closeup").filter((row) => row.includes("크게 보며 씀")).length, 1)
  assert.equal(t.rows("board").filter((row) => row.includes("크게 보며 씀")).length, 1)
})

test("A06-F-195 크게 보기 창 XSS: 받은 글 <script> → 글자 그대로, 스크립트 요소 없음", async () => {
  const t = await citizenTable({ phase: "DAY" })
  await t.openCloseup()
  await t.dayChat(1, "<script>alert(1)</script>")
  const row = t.rowEls("closeup")[0]
  assert.ok(row, "크게 보기 목록에 줄이 없음")
  assert.ok(row.textContent.includes("<script>alert(1)</script>"))
  assert.equal(row.querySelectorAll("script").length, 0)
})

test("A06-F-196 크게 보기 창에서 151자 → 상태 줄에 길이 문구", async () => {
  const t = await citizenTable({ phase: "DAY" })
  await t.openCloseup()
  await t.type("가".repeat(151), "closeup")
  await t.enter("closeup")
  assert.equal(t.statusText("closeup"), "메시지는 150자 이하로 입력해주세요.")
  assert.equal(chatEvents(t), 0)
})