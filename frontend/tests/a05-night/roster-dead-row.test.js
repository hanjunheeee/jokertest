// 밤 플레이어 목록 옆 창 시험(화면 부품): 마녀사냥꾼은 죽은 사람 줄에서 "확인"을 누를 수 있고, 다른 직업·죽은 나에겐 죽은 줄 단추가 안 생김
// 목록 시험목록/A05a-밤-차례-능력.md A05-F-712~713 (12-12 추가), 돌리기(frontend): node --experimental-test-module-mocks --test tests/a05-night/roster-dead-row.test.js
import test from "node:test"
import assert from "node:assert/strict"
// 가짜 브라우저 화면 + JSX 길 풀기 (시험 대상보다 먼저)
import "../helpers/domSetup.mjs"
import { createElement } from "react"

// jsdom에 없는 크기 감시 (목록 옆 창 스크롤 막대가 씀) → 아무것도 안 함
if (typeof globalThis.ResizeObserver !== "function") {
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }
  globalThis.window.ResizeObserver = globalThis.ResizeObserver
}

const kit = await import("./nightKit.mjs")
const { default: PlayerRosterListContent } = await import("../../src/domains/game/ingame/components/controls/playerRoster/PlayerRosterListContent.jsx")

test.afterEach(() => kit.reset())

// 목록 한 줄 (자리 번호로)
const row = (index) => document.querySelector(`[data-roster-player="${kit.uuidOf(index)}"]`)
// 그 줄의 단추 (보이는 글 → 눌리는지), 단추 없으면 빈 목록
const rowButtons = (index) => [...row(index).querySelectorAll('[role="group"] button')]
  .map((button) => ({ label: kit.shownLabel(button), enabled: !button.disabled, button }))
const describeRow = (index) => rowButtons(index).map((b) => `${b.label}${b.enabled ? "" : "(꺼짐)"}`).join(", ") || "단추 없음"
const hasDeathBadge = (index) => row(index).querySelector("[data-roster-death-badge]") !== null

// 내 차례가 열린 10명 판 + 목록 옆 창: 0 나, 3 죽은 사람, 4 산 시민
function rosterTurn(role, { dead = [3] } = {}) {
  const t = kit.openNight({ n: 10, me: 0, role, dead, dayIndex: role === "WITCH_HUNTER" ? 2 : 1 })
  kit.mountTable({ extra: [createElement(PlayerRosterListContent, { key: "roster" })] })
  t.turnStarts(role)
  return t
}

test("A05-F-712 10명 마녀사냥꾼 둘째 밤 목록: 죽은 줄에 눌리는 \"확인\"(배지 대신) → 누르면 그 사람으로 냄 → 그 줄 \"취소하기\", 산 줄엔 눌리는 확인 없음", async () => {
  const t = rosterTurn("WITCH_HUNTER")
  const confirm = rowButtons(3).find((b) => b.label === "확인")
  assert.ok(confirm?.enabled, `죽은 줄에 눌리는 확인이 없음: ${describeRow(3)}`)
  assert.equal(hasDeathBadge(3), false)
  assert.equal(rowButtons(4).some((b) => b.enabled), false, "산 줄에 눌리는 단추가 있음")
  kit.act(() => { kit.fireEvent.click(confirm.button) })
  await kit.settle()
  assert.deepEqual(t.nightSubmits(), [kit.uuidOf(3)])
  assert.ok(rowButtons(3).some((b) => b.label === "취소하기" && b.enabled), `낸 뒤 취소하기가 없음: ${describeRow(3)}`)
})

test("A05-F-713 10명 죽은 줄: 광대·의사·경비원 내 차례, 죽은 마녀사냥꾼 화면 → 죽은 줄 단추 없음, 사망 배지 그대로", () => {
  for (const role of ["JOKER", "DOCTOR", "GUARD"]) {
    rosterTurn(role)
    assert.deepEqual(rowButtons(3).map((b) => b.label), [], `${role} 화면 죽은 줄에 단추`)
    assert.equal(hasDeathBadge(3), true, `${role} 화면 죽은 줄 사망 배지 없음`)
    kit.reset()
  }
  // 나도 죽은 마녀사냥꾼: 차례가 와도 죽은 줄에 눌리는 단추 없음
  rosterTurn("WITCH_HUNTER", { dead: [0, 3] })
  assert.equal(rowButtons(3).some((b) => b.enabled), false, "죽은 마녀사냥꾼 화면 죽은 줄에 눌리는 단추")
  assert.equal(hasDeathBadge(3), true)
})
