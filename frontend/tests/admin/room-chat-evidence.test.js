// 관리자 신고 상세 시험: 대기방 채팅 신고 증거 → 채널 "대기방", 신고한 그 줄만 "신고한 말" 표시 (판 신고 증거는 표시 없음)
// 번호 A01-F-820~, 돌리기(frontend): node --experimental-test-module-mocks --test tests/admin/room-chat-evidence.test.js
import test from "node:test"
import assert from "node:assert/strict"
import { h, cleanup, openAt, createFakeServer } from "./a14-kit.mjs"

const { default: ReportsPage } = await import("../../src/admin/domains/reports/pages/ReportsPage.jsx")

test.afterEach(() => cleanup())

const TARGET = "a14f0000-0000-4000-8000-0000000000aa"
// 신고 상세 답 (서버 /reports/:id 모양, gameId 칸엔 방 id)
const detailOf = (messages) => ({
  ok: true,
  report: {
    id: 9, reporter: { uuid: "a14f0000-0000-4000-8000-0000000000bb", nickname: "가면신고" }, target: { uuid: TARGET, nickname: "가면대상" },
    gameId: "6f1c2d3e-0000-4000-8000-0000000a0820", reasonCode: "ABUSE", memo: null, status: "OPEN",
    createdAt: "2026-12-12T03:00:00.000Z", handledAt: null, handledBy: null,
  },
  evidence: { savedAt: "2026-12-12T03:01:00.000Z", messages },
  targetHistory: { bans: [], reportCount: 1 },
})
const say = (i, { from = TARGET, reported = false, channel = "ROOM" } = {}) =>
  ({ at: `2026-12-12T03:00:0${i}.000Z`, channel, senderUuid: from, nickname: `닉${i}`, text: `말${i}`, reported })

async function openWith(messages) {
  const server = createFakeServer()
  server.answer("GET /admin-api/reports/9", 200, detailOf(messages))
  await openAt("/reports/9", h(ReportsPage), "/reports/*")
}
const evidenceLines = () => [...document.querySelectorAll('[aria-label="채팅 증거"] li')].map((li) => li.textContent)

test("A01-F-820 대기방 증거 3줄(대상 말 2줄 중 1줄 신고) → 줄마다 [대기방], \"신고한 말\"은 그 한 줄만", async () => {
  await openWith([say(1), say(2, { reported: true }), say(3, { from: "someone-else" })])
  const lines = evidenceLines()
  assert.equal(lines.length, 3)
  assert.ok(lines.every((line) => line.includes("[대기방]")), lines.join(" | "))
  assert.deepEqual(lines.map((line) => line.includes("신고한 말")), [false, true, false])
})

test("A01-F-821 판 신고 증거(reported 없음) → \"신고한 말\" 표시 없음", async () => {
  await openWith([{ ...say(1, { channel: "DAY" }), reported: undefined }])
  assert.equal(evidenceLines().some((line) => line.includes("신고한 말")), false)
})
