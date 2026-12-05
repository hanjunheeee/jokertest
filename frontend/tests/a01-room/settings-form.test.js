// 설정 폼 ↔ 서버 값 시험: 서버 설정 → 폼 첫 값, 폼 → 설정 바꾸기 요청, 저장값 정리가 지운 3칸·모르는 칸 지움
// 목록 A01a "화면 PC" A01-F-049~060
import test from "node:test"
import assert from "node:assert/strict"

const { buildRoomSettingsFormState, buildUpdateRoomSettingsPayload, ERROR_CODES } =
  await import("../../src/domains/game/setup/utils/roomSettingsForm.js")
const { sanitizeRoomSettings } = await import("../../src/domains/game/setup/utils/roomSettingsSourceSanitize.js")

// 서버가 주는 설정 (정원 10·광대 2·60·60·90·자동)
const BASE = Object.freeze({
  maxPlayers: 10,
  jokerCount: 2,
  roleCompositionMode: "auto",
  dayDiscussionTime: 60,
  dayVoteTime: 60,
  nightActionTime: 90,
})

const REMOVED_KEYS = ["lightsOut", "soulBetting", "voteReveal"]

// 폼 → 바꾸기 요청 (방 room-1·요청 req-1·버전 3)
const updateOf = (form) => buildUpdateRoomSettingsPayload({
  ...form,
  roomId: "room-1",
  requestId: "req-1",
  expectedSettingsVersion: 3,
})

// 광대 수 칸은 없앰 (역할 구성의 광대 인원 줄이 대신함, 사용자 결정 2026-12-05) → 광대 수는 직업 수에서 봄
test("A01-F-049 서버 설정(코드·정원 7·광대 1·직접 J1D1G1W1) → 폼 정원 7·직업 수 광대 1·코드로만 참가 켜짐, 광대 수 칸 없음", () => {
  const roleCounts = { JOKER: 1, DOCTOR: 1, GUARD: 1, WITCH_HUNTER: 1 }
  const form = buildRoomSettingsFormState({
    accessType: "code",
    settings: { ...BASE, maxPlayers: 7, jokerCount: 1, roleCompositionMode: "custom", roleCounts },
  })
  assert.equal(form.ok, true)
  assert.equal(form.ranges["max-players"], 7)
  assert.equal(form.roleComposition.roleCounts.JOKER, 1)
  assert.equal(Object.hasOwn(form.ranges, "joker-count"), false)
  assert.equal(form.checks["private-lobby"], true)
})

// 옛 'auto' 설정 → 그 정원의 추천 구성 (직접 지정 모양)
const RECOMMENDED = {
  5: { JOKER: 1, DOCTOR: 1, GUARD: 0, WITCH_HUNTER: 0 },
  6: { JOKER: 1, DOCTOR: 1, GUARD: 1, WITCH_HUNTER: 0 },
  7: { JOKER: 1, DOCTOR: 1, GUARD: 1, WITCH_HUNTER: 1 },
  8: { JOKER: 2, DOCTOR: 2, GUARD: 1, WITCH_HUNTER: 1 },
  9: { JOKER: 2, DOCTOR: 2, GUARD: 2, WITCH_HUNTER: 1 },
  10: { JOKER: 2, DOCTOR: 2, GUARD: 2, WITCH_HUNTER: 2 },
}
for (const maxPlayers of [5, 6, 7, 8, 9, 10]) {
  test(`A01-F-049-${maxPlayers} 옛 'auto' 설정 정원 ${maxPlayers} → 폼 구성 'custom' + 추천 구성`, () => {
    const form = buildRoomSettingsFormState({ accessType: "open", settings: { ...BASE, maxPlayers, jokerCount: 1 } })
    assert.equal(form.ok, true)
    assert.deepEqual(form.roleComposition, { mode: "custom", roleCounts: RECOMMENDED[maxPlayers] })
  })
}

test("A01-F-049-11 roleCompositionMode 칸 없는 옛 설정 → 'auto'로 보고 추천 구성", () => {
  const { roleCompositionMode: _drop, ...legacy } = BASE
  const form = buildRoomSettingsFormState({ accessType: "open", settings: { ...legacy, maxPlayers: 6 } })
  assert.equal(form.ok, true)
  assert.deepEqual(form.roleComposition, { mode: "custom", roleCounts: RECOMMENDED[6] })
})

test("A01-F-049-12 직접 구성인데 jokerCount가 직업 수 광대와 다름 → 폼 오류 INVALID_ROLE_COUNTS (jokerCount)", () => {
  const form = buildRoomSettingsFormState({
    accessType: "open",
    settings: { ...BASE, maxPlayers: 7, jokerCount: 2, roleCompositionMode: "custom", roleCounts: RECOMMENDED[7] },
  })
  assert.equal(form.ok, false)
  assert.equal(form.code, ERROR_CODES.INVALID_ROLE_COUNTS)
  assert.equal(form.field, "jokerCount")
})

test("A01-F-050 재판 칸 없음·투표 90 → 폼 재판 90", () => {
  const form = buildRoomSettingsFormState({ accessType: "open", settings: { ...BASE, dayVoteTime: 90 } })
  assert.equal(form.ok, true)
  assert.equal(form.ranges["tribunal-time"], 90)
})

test("A01-F-051 직접 구성 서버 설정 → 폼 직접 지정·같은 수", () => {
  const roleCounts = { JOKER: 1, DOCTOR: 1, GUARD: 0, WITCH_HUNTER: 0 }
  const form = buildRoomSettingsFormState({
    accessType: "open",
    settings: { ...BASE, maxPlayers: 7, jokerCount: 1, roleCompositionMode: "custom", roleCounts },
  })
  assert.equal(form.ok, true)
  assert.deepEqual(form.roleComposition, { mode: "custom", roleCounts })
})

test("A01-F-052 지운 3칸 섞인 옛 설정 → 폼 상태에 그 칸 없음", () => {
  const form = buildRoomSettingsFormState({
    accessType: "open",
    settings: { ...BASE, lightsOut: true, soulBetting: true, voteReveal: false },
  })
  assert.equal(form.ok, true)
  const text = JSON.stringify(form)
  for (const key of REMOVED_KEYS) assert.equal(text.includes(key), false, `${key} 없음`)
  for (const id of ["lights-out", "soul-betting", "vote-reveal"]) assert.equal(text.includes(id), false, `${id} 없음`)
})

test("A01-F-053 [지금 동작] 정원 11 서버 값 → 폼 오류 OUT_OF_RANGE", () => {
  const form = buildRoomSettingsFormState({ accessType: "open", settings: { ...BASE, maxPlayers: 11 } })
  assert.equal(form.ok, false)
  assert.equal(form.code, ERROR_CODES.OUT_OF_RANGE)
})

test("A01-F-054 폼 + 방 id·버전 → 바꾸기 요청에 roomId·requestId·expectedSettingsVersion·칸들", () => {
  const form = buildRoomSettingsFormState({ accessType: "code", settings: { ...BASE, maxPlayers: 8 } })
  const payload = updateOf(form)
  assert.equal(payload.roomId, "room-1")
  assert.equal(payload.requestId, "req-1")
  assert.equal(payload.expectedSettingsVersion, 3)
  assert.equal(payload.accessType, "code")
  assert.equal(payload.maxPlayers, 8)
  // 옛 'auto' 설정이어도 요청은 늘 'custom' + 정원 8 추천 구성, jokerCount는 직업 수의 광대
  assert.equal(payload.jokerCount, 2)
  assert.equal(payload.roleCompositionMode, "custom")
  assert.deepEqual(payload.roleCounts, RECOMMENDED[8])
  assert.equal(payload.dayDiscussionTime, 60)
  assert.equal(payload.dayVoteTime, 60)
  assert.equal(payload.nightActionTime, 90)
})

test("A01-F-055 바꾸기 요청에 지운 3칸 없음", () => {
  const form = buildRoomSettingsFormState({
    accessType: "open",
    settings: { ...BASE, lightsOut: true, soulBetting: true, voteReveal: false },
  })
  const payload = updateOf(form)
  for (const key of REMOVED_KEYS) assert.equal(Object.hasOwn(payload, key), false, `${key} 없음`)
})

test("A01-F-056 바꾸기 요청: 재판 = 투표 → tribunalTime 없음", () => {
  const form = buildRoomSettingsFormState({ accessType: "open", settings: { ...BASE, tribunalTime: 60 } })
  const payload = updateOf(form)
  assert.equal(Object.hasOwn(payload, "tribunalTime"), false)
})

// 저장값 정리가 지운 3칸을 지움
const SANITIZE_CASES = [
  ["A01-F-057", "lightsOut", true],
  ["A01-F-058", "soulBetting", true],
  ["A01-F-059", "voteReveal", false],
]

for (const [no, key, value] of SANITIZE_CASES) {
  test(`${no} 저장값 정리에 ${key} → 결과에 없음`, () => {
    const { settings } = sanitizeRoomSettings({ ...BASE, [key]: value })
    assert.equal(Object.hasOwn(settings, key), false)
    assert.equal(settings.maxPlayers, 10)
  })
}

test("A01-F-060 [지금 동작] 저장값 정리에 모르는 칸 foo → 결과에 없음", () => {
  const { settings } = sanitizeRoomSettings({ ...BASE, foo: 1 })
  assert.equal(Object.hasOwn(settings, "foo"), false)
})

test("A01-F-060-2 바꾸기 요청: 직접 구성 폼 → 'custom' + roleCounts 그대로, jokerCount = roleCounts.JOKER", () => {
  const roleCounts = { JOKER: 1, DOCTOR: 2, GUARD: 0, WITCH_HUNTER: 1 }
  const form = buildRoomSettingsFormState({
    accessType: "open",
    settings: { ...BASE, maxPlayers: 9, jokerCount: 1, roleCompositionMode: "custom", roleCounts },
  })
  const payload = updateOf(form)
  assert.equal(payload.roleCompositionMode, "custom")
  assert.deepEqual(payload.roleCounts, roleCounts)
  assert.equal(payload.jokerCount, 1)
})

test("A01-F-060-3 바꾸기 요청: 옛 auto 구성을 그대로 넘겨도 → 'custom' + 그 정원 추천 구성", () => {
  const form = buildRoomSettingsFormState({ accessType: "open", settings: { ...BASE, maxPlayers: 5 } })
  const payload = updateOf({ ...form, roleComposition: { mode: "auto", roleCounts: null } })
  assert.equal(payload.roleCompositionMode, "custom")
  assert.deepEqual(payload.roleCounts, RECOMMENDED[5])
  assert.equal(payload.jokerCount, 1)
})
