// 방 만들기 직접 지정 계산 시험: 직접 지정 검사 글, 직업 칸 고를 수 있는 범위, 남는 시민 수
// 목록 A01a "화면 PC" A01-F-034~048
import test from "node:test"
import assert from "node:assert/strict"

const { validateRoleComposition, getRoleCountRange, deriveCitizenCount, getRecommendedRoleCounts } =
  await import("../../src/domains/game/setup/utils/roleComposition.js")

// 구성 줄임말 → 직업 수 (예: "J2D1" → { JOKER: 2, DOCTOR: 1, GUARD: 0, WITCH_HUNTER: 0 })
const counts = (code) => {
  const map = { J: "JOKER", D: "DOCTOR", G: "GUARD", W: "WITCH_HUNTER" }
  const out = { JOKER: 0, DOCTOR: 0, GUARD: 0, WITCH_HUNTER: 0 }
  for (const [, letter, n] of code.matchAll(/([JDGW])(\d)/g)) out[map[letter]] = Number(n)
  return out
}

const custom = (maxPlayers, code) => validateRoleComposition({ mode: "custom", roleCounts: counts(code), maxPlayers })

test("A01-F-034 정원 5 J1 → 통과", () => {
  assert.deepEqual(custom(5, "J1"), { ok: true })
})

test("A01-F-035 정원 5 J0 → '광대는 최소 1명이어야 합니다.'", () => {
  const r = custom(5, "J0")
  assert.equal(r.ok, false)
  assert.equal(r.message, "광대는 최소 1명이어야 합니다.")
})

test("A01-F-036 정원 5 J3 → '광대는 최대 2명까지…'", () => {
  const r = custom(5, "J3")
  assert.equal(r.ok, false)
  assert.match(r.message, /^광대는 최대 2명까지/)
})

test("A01-F-037 정원 5 J1D3 → '특수직업은 각각 최대 2명까지…'", () => {
  const r = custom(5, "J1D3")
  assert.equal(r.ok, false)
  assert.match(r.message, /^특수직업은 각각 최대 2명까지/)
})

test("A01-F-038 정원 5 J2D2G1W1 → '지정한 역할 인원의 합이 최대 플레이어 수를 넘습니다.'", () => {
  const r = custom(5, "J2D2G1W1")
  assert.equal(r.ok, false)
  assert.equal(r.message, "지정한 역할 인원의 합이 최대 플레이어 수를 넘습니다.")
})

test("A01-F-039 정원 6 J2D2G1W1 → 통과", () => {
  assert.deepEqual(custom(6, "J2D2G1W1"), { ok: true })
})

test("A01-F-040 정원 5 J2D1G1W1 → 통과 (시민 0명)", () => {
  assert.deepEqual(custom(5, "J2D1G1W1"), { ok: true })
})

// 자동/직접을 합침 (사용자 결정 2026-12-05): 검사는 늘 함, 옛 'auto' 표시를 실어도 건너뛰지 않음
test("A01-F-041 mode 'auto'를 실어도 검사함 (J3D3 → 광대 상한 글)", () => {
  const r = validateRoleComposition({ mode: "auto", roleCounts: counts("J3D3"), maxPlayers: 5 })
  assert.equal(r.ok, false)
  assert.equal(r.code, "JOKER_COUNT_ABOVE_LIMIT")
})

test("A01-F-041-2 mode 없이도 검사함 (정원 5 J2D2G2 → 합 넘음 글, 정원 6 J2D2G2 → 통과)", () => {
  const over = validateRoleComposition({ roleCounts: counts("J2D2G2"), maxPlayers: 5 })
  assert.equal(over.ok, false)
  assert.equal(over.message, "지정한 역할 인원의 합이 최대 플레이어 수를 넘습니다.")
  assert.deepEqual(validateRoleComposition({ roleCounts: counts("J2D2G2"), maxPlayers: 6 }), { ok: true })
})

// 직업 칸 고를 수 있는 범위
const RANGE_CASES = [
  ["A01-F-042", "광대", "JOKER", 5, { min: 1, max: 2 }],
  ["A01-F-043", "의사", "DOCTOR", 5, { min: 0, max: 2 }],
  ["A01-F-044", "광대", "JOKER", 10, { min: 1, max: 2 }],
  ["A01-F-045", "경비원", "GUARD", 10, { min: 0, max: 2 }],
]

for (const [no, label, role, maxPlayers, expected] of RANGE_CASES) {
  test(`${no} ${label} 칸 정원 ${maxPlayers} → ${expected.min}~${expected.max}`, () => {
    assert.deepEqual(getRoleCountRange(role, maxPlayers), expected)
  })
}

// 남는 시민 수
const CITIZEN_CASES = [
  ["A01-F-046", 10, "J1D1", 8],
  ["A01-F-047", 5, "J2D1G1W1", 0],
  ["A01-F-048", 5, "J2D2G2", null],
]

for (const [no, maxPlayers, code, expected] of CITIZEN_CASES) {
  test(`${no} 정원 ${maxPlayers} ${code} → 시민 ${expected === null ? "계산 못 함(null)" : expected}`, () => {
    assert.equal(deriveCitizenCount(maxPlayers, counts(code)), expected)
  })
}

// 정원별 추천 구성 (사용자 결정 2026-12-05): 광·의·경·마 수와 남는 귀족 수, 추천 구성은 늘 검사 통과
const RECOMMENDED_CASES = [
  ["A01-F-048-2", 5, "J1D1", 3],
  ["A01-F-048-3", 6, "J1D1G1", 3],
  ["A01-F-048-4", 7, "J1D1G1W1", 3],
  ["A01-F-048-5", 8, "J2D2G1W1", 2],
  ["A01-F-048-6", 9, "J2D2G2W1", 2],
  ["A01-F-048-7", 10, "J2D2G2W2", 2],
]

for (const [no, maxPlayers, code, citizen] of RECOMMENDED_CASES) {
  test(`${no} 정원 ${maxPlayers} 추천 구성 → ${code}, 귀족 ${citizen}, 검사 통과`, () => {
    const recommended = getRecommendedRoleCounts(maxPlayers)
    assert.deepEqual(recommended, counts(code))
    assert.equal(deriveCitizenCount(maxPlayers, recommended), citizen)
    assert.deepEqual(validateRoleComposition({ roleCounts: recommended, maxPlayers }), { ok: true })
  })
}

test("A01-F-048-8 추천 구성은 사본 (고쳐도 다음 부름에 안 번짐), 표 밖 정원(4·11·숫자 아님) → null", () => {
  const first = getRecommendedRoleCounts(5)
  first.JOKER = 2
  assert.equal(getRecommendedRoleCounts(5).JOKER, 1)
  for (const bad of [4, 11, "5", null, undefined]) assert.equal(getRecommendedRoleCounts(bad), null)
})

test("A01-F-048-9 귀족 = 정원 − 지정한 역할 (2명 넘어도 그대로): 정원 10 J1 → 9, 정원 7 J2D2G2W1 → 0", () => {
  assert.equal(deriveCitizenCount(10, counts("J1")), 9)
  assert.equal(deriveCitizenCount(7, counts("J2D2G2W1")), 0)
})
