// 판 채팅 줄 닉네임 시험: 이름에만 그 사람 색+그림자(플레이트 없음), 말은 기본 글자색, 설정 끄면 기본색, 죽은 사람 줄은 회색 이름
// 목록 A06-판중-채팅.md 화면 PC 번호 A06-F-202~218 (플레이트 제거 후 PC·모바일 목록 규칙과 같음)
import test from "node:test"
import assert from "node:assert/strict"
import { openTable, resetTable, startFakeClock, tick, useSettingsStore } from "./a06Kit.mjs"

const { INTRO_HOLD_MS } = await import("../../src/domains/game/ingame/constants/tribunalPresentation/ingameTribunalPresentationLayout.js")

const { INGAME_PLAYER_THEME_PALETTE, THEME_TEXT_SHADOW } = await import("../../src/shared/constants/ingamePlayerTheme.js")
const { DEAD_CHAT_NAME_COLOR, resolvePlayerListNicknameStyle } = await import("../../src/domains/game/ingame/utils/chatNameBand.js")

const firstChatChecks = useSettingsStore.getState().chatChecks
test.afterEach(() => {
  useSettingsStore.setState({ chatChecks: firstChatChecks })
  return resetTable()
})

// "#ffffff" → "rgb(255, 255, 255)" (jsdom style.color 모양)
const rgbText = (hex) => `rgb(${[0, 2, 4].map((at) => parseInt(hex.replace("#", "").slice(at, at + 2), 16)).join(", ")})`
const nickOf = (li) => li.querySelector("[data-chat-nickname], [data-tribunal-chat-nickname]")
const bodyOf = (li) => [...li.querySelectorAll("span")].at(-1)
const rowByText = (rows, text) => rows.find((li) => li.textContent.includes(text))
const setNicknameColor = (on) => useSettingsStore.setState({ chatChecks: { ...firstChatChecks, "nickname-color": on } })

INGAME_PLAYER_THEME_PALETTE.forEach((entry, index) => {
  test(`A06-F-${202 + index} 채팅 이름 색 ${index}번(${entry.color}) → 테마 글자색+그림자, 배경 없음`, () => {
    const style = resolvePlayerListNicknameStyle({ color: entry.color })
    assert.ok(style, "스타일이 없음")
    assert.equal(style.color, entry.color)
    assert.equal(style.textShadow, THEME_TEXT_SHADOW)
  })
})

test("A06-F-212 10명 판 낮 채팅 → 줄마다 이름만 그 사람 색(플레이트 없음), 말 칸엔 색 없음", async () => {
  const t = await openTable({ n: 10, me: 0, roles: { 9: "JOKER" }, phase: "DAY", view: "page" })
  for (let i = 1; i < 10; i += 1) await t.dayChat(i, `말${i}`)
  const rows = t.rowEls("board")
  for (let i = 1; i < 10; i += 1) {
    const li = rowByText(rows, `말${i}`)
    const nick = nickOf(li)
    assert.ok(nick, `${i}번 줄 테마 닉네임 없음`)
    assert.equal(nick.textContent, t.nick(i))
    assert.equal(nick.style.color, rgbText(INGAME_PLAYER_THEME_PALETTE[i].color), `${i}번 이름 색`)
    assert.equal(nick.style.backgroundColor, "", `${i}번 이름 플레이트 배경`)
    assert.ok(nick.style.textShadow, `${i}번 이름 그림자`)
    assert.equal(bodyOf(li).style.color, "", `${i}번 말 칸에 색이 들어감`)
  }
})

test("A06-F-213 \"닉네임 색상 표시\" 끔 → 테마 닉네임 없음, 이름·말 모두 기본색", async () => {
  setNicknameColor(false)
  const t = await openTable({ n: 6, me: 0, roles: { 5: "JOKER" }, phase: "DAY", view: "page" })
  await t.dayChat(1, "끈 줄")
  const li = rowByText(t.rowEls("board"), "끈 줄")
  assert.equal(nickOf(li), null)
  for (const span of li.querySelectorAll("span")) assert.equal(span.style.color, "", "칸에 색이 들어감")
})

test("A06-F-214 죽은 사람 줄 → 이름은 회색+그림자, 말은 기본색 / 산 사람 줄 이름은 그 사람 색", async () => {
  const t = await openTable({ n: 7, me: 3, roles: { 0: "JOKER", 5: "DOCTOR" }, dead: [3, 4], phase: "DAY", view: "page" })
  await t.dayChat(1, "산사람말")
  await t.deadChat(4, "죽은사람말")
  const rows = t.rowEls("board")
  const dead = rowByText(rows, "죽은사람말")
  assert.equal(nickOf(dead).style.color, rgbText(DEAD_CHAT_NAME_COLOR))
  assert.equal(nickOf(dead).style.backgroundColor, "")
  assert.equal(bodyOf(dead).style.color, "")
  assert.equal(nickOf(rowByText(rows, "산사람말")).style.color, rgbText(INGAME_PLAYER_THEME_PALETTE[1].color))
})

test("A06-F-215 죽은 사람 줄은 \"닉네임 색상 표시\" 꺼도 회색 이름 (산 사람 줄과 구분)", async () => {
  setNicknameColor(false)
  const t = await openTable({ n: 7, me: 3, roles: { 0: "JOKER", 5: "DOCTOR" }, dead: [3, 4], phase: "DAY", view: "page" })
  await t.dayChat(1, "산사람말")
  await t.deadChat(4, "죽은사람말")
  const rows = t.rowEls("board")
  assert.equal(nickOf(rowByText(rows, "죽은사람말"))?.style.color, rgbText(DEAD_CHAT_NAME_COLOR))
  assert.equal(nickOf(rowByText(rows, "산사람말")), null)
})

test("A06-F-216 크게 보기 창 줄도 같은 규칙 (테마 이름+그림자, 말 기본색)", async () => {
  const t = await openTable({ n: 6, me: 0, roles: { 5: "JOKER" }, phase: "DAY", view: "page" })
  await t.openCloseup()
  await t.dayChat(2, "크게말")
  const li = rowByText(t.rowEls("closeup"), "크게말")
  assert.equal(nickOf(li)?.style.color, rgbText(INGAME_PLAYER_THEME_PALETTE[2].color))
  assert.equal(nickOf(li)?.style.backgroundColor, "")
  assert.equal(bodyOf(li).style.color, "")
})

test("A06-F-217 닉네임은 인라인 텍스트만, 줄 글은 그대로 '닉네임:\"글\"'", async () => {
  const t = await openTable({ n: 6, me: 0, roles: { 5: "JOKER" }, phase: "DAY", view: "page" })
  await t.dayChat(1, "높이")
  const li = rowByText(t.rowEls("board"), "높이")
  const nick = nickOf(li)
  assert.equal(nick.tagName, "SPAN")
  assert.equal(nick.style.backgroundColor, "")
  assert.equal(li.textContent, `${t.nick(1)}:"높이"`)
})

test("A06-F-218 재판 창 채팅 줄: 이름은 테마 색+그림자(플레이트 없음), 말은 기본색", async () => {
  startFakeClock()
  const t = await openTable({ n: 7, me: 1, roles: { 0: "JOKER", 5: "DOCTOR" }, phase: "DAY", view: "page" })
  await t.openTribunal(3)
  await tick(INTRO_HOLD_MS)
  await t.dayChat(2, "재판말")
  const li = rowByText(t.rowEls("tribunal"), "재판말")
  assert.ok(li, "재판 창 줄이 없음 (준비 잘못)")
  const nick = li.querySelector("[data-tribunal-chat-nickname]")
  assert.ok(nick, "재판 줄 테마 닉네임이 없음")
  assert.equal(nick.style.color, rgbText(INGAME_PLAYER_THEME_PALETTE[2].color))
  assert.ok(nick.style.textShadow, "이름 그림자 없음")
  assert.equal(nick.style.backgroundColor, "", "이름 플레이트 배경이 남음")
  assert.equal(bodyOf(li).style.color, "")
})