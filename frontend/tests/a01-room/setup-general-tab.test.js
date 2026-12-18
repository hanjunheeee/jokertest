// 방 만들기 화면 일반 탭 시험: 코드로만 참가 칸, 처음 값, 경계 단추 꺼짐, 역할별 인원 칸(정원별 추천 구성·정원 바꾸면 다시 채움)·시민 수 글·합 넘음 오류·안내 글
// 자동/직접 지정 고르기와 광대 수 칸은 없앰 (사용자 결정 2026-12-05)
// 목록 A01a "화면 PC" A01-F-101~128, 설정 패널(만들기 모드)을 그려서 봄
import test from "node:test"
import assert from "node:assert/strict"
import "../helpers/domSetup.mjs"

const React = await import("react")
const { render, screen, cleanup, fireEvent } = await import("@testing-library/react")
const { default: GameSetupPanel } = await import("../../src/domains/game/setup/components/GameSetupPanel.jsx")
const H = await import("./a01a-helpers.mjs")

test.afterEach(() => cleanup())

const MAX = "최대 플레이어 수"
const JOKER = "광대 인원"
const ROLE_LABELS = { JOKER: "광대 인원", DOCTOR: "의사 인원", GUARD: "경비원 인원", WITCH_HUNTER: "마녀사냥꾼 인원" }

const renderPanel = () =>
  render(React.createElement(GameSetupPanel, { visible: true, isCreating: false, onCreateGame: () => {} }))
const bodyText = () => document.body.textContent
const createButton = () => H.buttonNamed("게임 만들기")

// 정원별 추천 구성 (사용자 결정 2026-12-05)
const RECOMMENDED = {
  5: { JOKER: 1, DOCTOR: 1, GUARD: 0, WITCH_HUNTER: 0 },
  6: { JOKER: 1, DOCTOR: 1, GUARD: 1, WITCH_HUNTER: 0 },
  7: { JOKER: 1, DOCTOR: 1, GUARD: 1, WITCH_HUNTER: 1 },
  8: { JOKER: 2, DOCTOR: 2, GUARD: 1, WITCH_HUNTER: 1 },
  9: { JOKER: 2, DOCTOR: 2, GUARD: 2, WITCH_HUNTER: 1 },
  10: { JOKER: 2, DOCTOR: 2, GUARD: 2, WITCH_HUNTER: 2 },
}
const roleValues = () => Object.fromEntries(Object.entries(ROLE_LABELS).map(([role, label]) => [role, H.stepperValue(label)]))

// 직업 수 맞춤 (안 준 직업은 광대 1·나머지 0, 예: { JOKER: 1, DOCTOR: 2 }), 정원을 바꾸면 추천 구성으로 다시 채워지니 정원 뒤에 부름
function setCounts(counts = {}) {
  const target = { JOKER: 1, DOCTOR: 0, GUARD: 0, WITCH_HUNTER: 0, ...counts }
  for (const [role, label] of Object.entries(ROLE_LABELS)) H.stepTo(label, target[role])
}

test("A01-F-101 일반 탭 → '코드로만 참가' 체크칸 + '방 목록에 코드 필요로 표시되며…' 글", () => {
  renderPanel()
  const box = screen.getByRole("checkbox", { name: "코드로만 참가" })
  assert.equal(box.getAttribute("aria-checked"), "false")
  assert.match(bodyText(), /방 목록에 코드 필요로 표시되며/)
})

test("A01-F-102 처음 값: 정원 칸 10", () => {
  renderPanel()
  assert.equal(H.stepperValue(MAX), 10)
})

test("A01-F-103 처음 값: 정원 10 추천 구성 (광대·의사·경비원·마녀사냥꾼 2명씩), 광대 수 칸 없음", () => {
  renderPanel()
  assert.deepEqual(roleValues(), RECOMMENDED[10])
  assert.equal(H.buttonNamed("광대(마피아) 플레이어 수 증가"), null)
})

const EDGE_CASES = [
  ["A01-F-104", "정원 5까지 내림 → − 꺼짐", MAX, 5, "감소"],
  ["A01-F-105", "정원 10 → + 꺼짐", MAX, 10, "증가"],
  ["A01-F-106", "광대 1 → − 꺼짐", JOKER, 1, "감소"],
  ["A01-F-107", "광대 2 → + 꺼짐", JOKER, 2, "증가"],
]

for (const [no, name, label, value, side] of EDGE_CASES) {
  test(`${no} ${name}`, () => {
    renderPanel()
    H.stepTo(label, value)
    assert.equal(H.buttonNamed(`${label} ${side}`).disabled, true)
    // 반대쪽은 켜져 있음 (늘 꺼진 단추가 아님)
    assert.equal(H.buttonNamed(`${label} ${side === "감소" ? "증가" : "감소"}`).disabled, false)
  })
}

test("A01-F-108 '역할 구성' 자동/직접 지정 고르기 칸 없음", () => {
  renderPanel()
  assert.equal(H.buttonNamed("역할 구성 증가"), null)
  assert.equal(H.buttonNamed("역할 구성 감소"), null)
  assert.equal(bodyText().includes("자동은 인원 수에 맞춰"), false)
})

test("A01-F-109 처음부터 광대·의사·경비원·마녀사냥꾼 인원 칸 + '귀족: 2명 (자동 계산)'", () => {
  renderPanel()
  for (const label of Object.values(ROLE_LABELS)) assert.ok(H.buttonNamed(`${label} 증가`), `${label} 있음`)
  assert.ok(bodyText().includes("귀족: 2명 (자동 계산)"))
  assert.ok(bodyText().includes("지정한 인원 합계: 8 / 10명"))
})

// 정원을 바꾸면 그 정원의 추천 구성으로 다시 채움 (손댄 수도 덮음)
for (const maxPlayers of [5, 6, 7, 8, 9]) {
  test(`A01-F-109-${maxPlayers} 정원 ${maxPlayers}로 바꿈 → 추천 구성 + 귀족 ${maxPlayers - Object.values(RECOMMENDED[maxPlayers]).reduce((a, b) => a + b, 0)}명`, () => {
    renderPanel()
    H.stepTo(MAX, maxPlayers)
    assert.deepEqual(roleValues(), RECOMMENDED[maxPlayers])
    const fixed = Object.values(RECOMMENDED[maxPlayers]).reduce((a, b) => a + b, 0)
    assert.ok(bodyText().includes(`귀족: ${maxPlayers - fixed}명 (자동 계산)`))
    assert.equal(createButton().disabled, false)
  })
}

test("A01-F-109-10 직업 수를 손댄 뒤 정원 바꿈 → 손댄 수 버리고 새 정원 추천 구성", () => {
  renderPanel()
  setCounts({ JOKER: 1, DOCTOR: 0, GUARD: 0, WITCH_HUNTER: 1 })
  H.stepTo(MAX, 9)
  assert.deepEqual(roleValues(), RECOMMENDED[9])
  H.stepTo(MAX, 10)
  assert.deepEqual(roleValues(), RECOMMENDED[10])
})

// 정원 5~10 × 직접 J1 → 시민 정원-1명
const CITIZEN_NOS = ["A01-F-110", "A01-F-111", "A01-F-112", "A01-F-113", "A01-F-114", "A01-F-115"]
for (const [i, maxPlayers] of [5, 6, 7, 8, 9, 10].entries()) {
  test(`${CITIZEN_NOS[i]} 정원 ${maxPlayers} 직접 J1 → '귀족: ${maxPlayers - 1}명 (자동 계산)', '지정한 인원 합계: 1 / ${maxPlayers}명'`, () => {
    renderPanel()
    H.stepTo(MAX, maxPlayers)
    setCounts({ JOKER: 1 })
    assert.ok(bodyText().includes(`귀족: ${maxPlayers - 1}명 (자동 계산)`))
    assert.ok(bodyText().includes(`지정한 인원 합계: 1 / ${maxPlayers}명`))
  })
}

const PLUS_NOS = [["A01-F-116", "JOKER"], ["A01-F-117", "DOCTOR"], ["A01-F-118", "GUARD"], ["A01-F-119", "WITCH_HUNTER"]]
for (const [no, role] of PLUS_NOS) {
  test(`${no} 정원 10 ${ROLE_LABELS[role]} 2까지 올림 → + 꺼짐`, () => {
    renderPanel()
    setCounts({ JOKER: 1 })
    H.stepTo(ROLE_LABELS[role], 2)
    assert.equal(H.buttonNamed(`${ROLE_LABELS[role]} 증가`).disabled, true)
  })
}

test("A01-F-120 광대 인원 1 → − 꺼짐", () => {
  renderPanel()
  setCounts({ JOKER: 1 })
  assert.equal(H.buttonNamed("광대 인원 감소").disabled, true)
})

// 정원 5~10 × J2D2G2W2(8명분)
const OVER_NOS = ["A01-F-121", "A01-F-122", "A01-F-123", "A01-F-124", "A01-F-125", "A01-F-126"]
const OVER_MSG = "지정한 역할 인원의 합이 최대 플레이어 수를 넘습니다."
for (const [i, maxPlayers] of [5, 6, 7, 8, 9, 10].entries()) {
  const over = maxPlayers < 8
  test(`${OVER_NOS[i]} 정원 ${maxPlayers} J2D2G2W2 → ${over ? "오류 글 + '게임 만들기' 꺼짐" : "글 없음·켜짐"}`, () => {
    renderPanel()
    H.stepTo(MAX, maxPlayers)
    setCounts({ JOKER: 2, DOCTOR: 2, GUARD: 2, WITCH_HUNTER: 2 })
    assert.equal(bodyText().includes(OVER_MSG), over)
    assert.equal(createButton().disabled, over)
  })
}

test("A01-F-127 정원 5 J2D1G1W1 → '귀족: 0명', 만들기 켜짐", () => {
  renderPanel()
  H.stepTo(MAX, 5)
  setCounts({ JOKER: 2, DOCTOR: 1, GUARD: 1, WITCH_HUNTER: 1 })
  assert.ok(bodyText().includes("귀족: 0명"))
  assert.equal(createButton().disabled, false)
})

test("A01-F-128 역할 구성 칸 → 귀족 수 안내 글 (정원 − 지정한 역할)", () => {
  renderPanel()
  assert.ok(bodyText().includes("귀족 수는 정원에서 지정한 역할을 뺀 나머지로 정해집니다."))
  assert.equal(bodyText().includes("게임 시작 시점의 실제 참가 인원"), false)
})

test("A01-F-129 '최대 플레이어 수' 옆 tip → hover 시 옆 양피지 대제목 '[tip]'", () => {
  renderPanel()
  assert.ok(bodyText().includes("최대 플레이어 수"))
  const trigger = screen.getByTestId("room-setup-tip-trigger")
  assert.ok(trigger, "퀘스천마크 단추 없음")
  const titleRow = trigger.closest("[data-setup-row]")
  assert.ok(titleRow?.textContent.includes("최대 플레이어 수"), "tip이 최대 플레이어 수 줄에 없음")
  const host = trigger.parentElement
  fireEvent.mouseEnter(host)
  const popover = screen.getByTestId("room-setup-tip-popover")
  assert.ok(popover, "tip 양피지가 안 뜸")
  assert.match(popover.textContent, /\[tip\]/)
})

// tip 본문에 넣을 정원별 추천 구성 줄 (CLAUDE.md 3절 표를 손으로 옮긴 값 — 추천 표 RECOMMENDED_ROLE_COUNTS가 바뀌면 여기서 걸림)
const TIP_LINES = [
  "5명: 광1 의1 귀3",
  "6명: 광1 의1 경1 귀3",
  "7명: 광1 의1 경1 마1 귀3",
  "8명: 광2 의2 경1 마1 귀2",
  "9명: 광2 의2 경2 마1 귀2",
  "10명: 광2 의2 경2 마2 귀2",
]

test("A01-F-129-2 tip 본문 줄 = 정원별 추천 구성 6줄(CLAUDE.md 3절 표), 줄마다 합 = 정원", async () => {
  const { buildRecommendedRoleLines, ROOM_SETUP_TIP_LEGEND } = await import("../../src/domains/game/setup/constants/roomSetupTipContent.js")
  const lines = buildRecommendedRoleLines()
  assert.deepEqual(lines.map((l) => l.text), TIP_LINES)
  assert.deepEqual(lines.map((l) => l.maxPlayers), [5, 6, 7, 8, 9, 10])
  for (const { maxPlayers, text } of lines) {
    const sum = [...text.split(":")[1].matchAll(/\d+/g)].reduce((a, m) => a + Number(m[0]), 0)
    assert.equal(sum, maxPlayers, `${text} 합이 정원과 다름`)
  }
  assert.equal(ROOM_SETUP_TIP_LEGEND, "광 광대 · 의 의사 · 경 경비원 · 마 마녀사냥꾼 · 귀 귀족")
})

test("A01-F-129-3 tip hover → 본문 칸에 머리 글 '정원별 추천 구성'·6줄·줄임말 풀이가 차례대로", () => {
  renderPanel()
  fireEvent.mouseEnter(screen.getByTestId("room-setup-tip-trigger").parentElement)
  const body = screen.getByTestId("room-setup-tip-popover").querySelector("[data-room-setup-tip-body]")
  assert.ok(body, "본문 칸 없음")
  const rows = [...body.querySelectorAll("p")].map((p) => p.textContent)
  assert.deepEqual(rows, ["정원별 추천 구성", ...TIP_LINES, "광 광대 · 의 의사 · 경 경비원 · 마 마녀사냥꾼 · 귀 귀족"])
})
