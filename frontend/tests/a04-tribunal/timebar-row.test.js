// 재판 중 시간 시험(jsdom): 다 내 마감이 당겨지면 "[5초 뒤 마감]"과 줄어드는 남은 시간, 재판 시작 시간, 판정 단추 없음, 재판 단계 글
// 12-03 b0e78a29부터 재판 중엔 위쪽 시간 바에 시계가 없고 재판 창 채팅 위 칸(명패·시계)에 보임 → 시계·단계 글은 그 칸에서 봄
// 목록 docs/게임_의도_2026-11-15/시험목록/A04-재판.md A04-F-238~243, A04-F-269, A04-F-279
import test from "node:test"
import assert from "node:assert/strict"
import { openTable, resetTable, RTL, useFakeClock, tick } from "./tribunalTable.mjs"

const { INTRO_HOLD_MS } = await import("../../src/domains/game/ingame/constants/tribunalPresentation/ingameTribunalPresentationLayout.js")

test.afterEach(resetTable)

const { screen, within } = RTL

// 위쪽 시간 바 (제 N일 시간 흐름)
const timebar = (t) => screen.getByLabelText(`제 ${t.dayIndex}일 시간 흐름`)
// 재판 창 채팅 위 명패·시계 칸 (없으면 null)
const tribunalStrip = () => screen.queryByLabelText("최후의 반론 채팅")?.querySelector("[data-ingame-chat-phase-timer-strip]") ?? null
const stripStatus = () => tribunalStrip()?.querySelector("p")?.textContent ?? null
const timerText = () => tribunalStrip()?.querySelector('[role="timer"]')?.textContent ?? null

// 재판 중인 인게임 화면 (가짜 시계), 처음 연출 1초 뒤 재판 창 채팅이 열릴 때까지
async function tribunalPage(n, { seconds = 60 } = {}) {
  useFakeClock()
  const t = await openTable({ n, view: "page" })
  await t.openTribunal(3, { seconds })
  await tick(INTRO_HOLD_MS)
  assert.ok(tribunalStrip(), "재판 창 채팅 위 시계 칸이 없음")
  return t
}

test("A04-F-279 7명 판: 재판이 열리면 위쪽 시간 바엔 시계가 없고, 단추를 안 눌러도 재판 창 채팅 위 칸에 남은 시간이 보임 (60초, 연출 1초 뒤 00:59)", async () => {
  const t = await tribunalPage(7, { seconds: 60 })
  assert.equal(within(timebar(t)).queryByRole("timer"), null, "재판 중인데 위쪽 시간 바에 시계가 남음")
  assert.equal(timerText(), "00:59")
})

test("A04-F-238 6명 판: 재판 중 마감 당김 알림 → 재판 창 시계 칸 글 \"[5초 뒤 마감]\"", async () => {
  const t = await tribunalPage(6)
  assert.notEqual(stripStatus(), "[5초 뒤 마감]")
  await t.settle()
  assert.equal(stripStatus(), "[5초 뒤 마감]")
})

test("A04-F-239 6명 판: 당긴 남은 시간 00:05 → 가짜 시계 1초 → 00:04", async () => {
  const t = await tribunalPage(6)
  await t.settle()
  assert.equal(timerText(), "00:05")
  await tick(1_000)
  assert.equal(timerText(), "00:04")
})

// 재판 시간 설정 → 연출 1초 뒤 시계 (15초면 00:14)
;[
  ["A04-F-240", 15, "00:14"],
  ["A04-F-241", 60, "00:59"],
  ["A04-F-242", 120, "01:59"],
].forEach(([id, seconds, clock]) => {
  test(`${id} 7명 판: 재판 ${seconds}초 시작 → 연출 1초 뒤 재판 창 시계 ${clock}`, async () => {
    await tribunalPage(7, { seconds })
    assert.equal(timerText(), clock)
  })
})

test("A04-F-243 8명 판: 재판 중 시간 바 행동 줄에 \"재판 판정\"·\"낮 집계\"·\"밤 종료\" 단추 없음", async () => {
  const t = await tribunalPage(8)
  for (const name of ["재판 판정", "낮 집계", "밤 종료"]) {
    assert.equal(screen.queryByRole("button", { name }), null, `${name} 단추가 있음`)
  }
  assert.equal(within(timebar(t)).queryByLabelText("단계 행동"), null)
})

test("A04-F-269 7명 판: 재판 중 재판 창 시계 칸 → \"재판\"·\"진행 중\" 글", async () => {
  await tribunalPage(7)
  assert.match(stripStatus() ?? "", /재판/)
  assert.match(stripStatus() ?? "", /진행 중/)
})
