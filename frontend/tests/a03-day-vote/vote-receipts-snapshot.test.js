import test from "node:test"
import assert from "node:assert/strict"
import { readPublicVoteReceiptCounts } from "../../src/domains/game/ingame/utils/snapshot/voteReceipts.js"

const roster = new Map([
  ["p1", {}],
  ["p2", {}],
])

test("낮 투표 스냅샷: 공개 득표 수만 받음", () => {
  const counts = readPublicVoteReceiptCounts({
    phase: "DAY",
    dayPhase: "DAY_VOTE",
    publicVoteReceiptCounts: { p2: 3, p1: 1 },
  }, roster)
  assert.deepEqual(counts, { p2: 3, p1: 1 })
})

test("재판 아닐 때: 득표 수 칸 비움", () => {
  const counts = readPublicVoteReceiptCounts({
    phase: "DAY",
    dayPhase: "DAY_DISCUSSION",
    publicVoteReceiptCounts: { p1: 1 },
  }, roster)
  assert.equal(counts, null)
})