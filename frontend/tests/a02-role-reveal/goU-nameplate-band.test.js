// 카드 이름판 시험: 테마 색+그림자만(알약 플레이트 없음) + 판 화면 카드 닉네임이 이름판 안에 그려짐 (화면 부품)
// 목록 A02-F-201~214 (PC·모바일 목록 닉네임 규칙과 같음)
import test, { mock } from "node:test"
import assert from "node:assert/strict"
import { RTL, dismissOverlays, installSocket, loginAs, renderInGamePage, resetAll, useInGameStore } from "./a02Render.mjs"
import { buildGameStarted, nextGameId, seatCode } from "./a02Fixtures.mjs"

const { createElement: h } = await import("react")

const { INGAME_PLAYER_THEME_PALETTE, THEME_TEXT_SHADOW } = await import("../../src/shared/constants/ingamePlayerTheme.js")
const { resolvePlayerListNicknameStyle } = await import("../../src/domains/game/ingame/utils/chatNameBand.js")
const { default: InGamePlayerCard } = await import("../../src/domains/game/ingame/components/board/InGamePlayerCard.jsx")
const { resolveInGamePlayerTheme } = await import("../../src/shared/constants/ingamePlayerTheme.js")
const { INGAME_PLAYER_STATUS } = await import("../../src/domains/game/shared/constants/ingamePlayerStatus.js")

test.afterEach(() => {
  resetAll()
  mock.timers.reset()
})

const rgbText = (hex) => `rgb(${[0, 2, 4].map((at) => parseInt(hex.replace("#", "").slice(at, at + 2), 16)).join(", ")})`
const plainPlatesIn = (root) => [...root.querySelectorAll("[data-ingame-nameplate-plain]")]

INGAME_PLAYER_THEME_PALETTE.forEach((entry, index) => {
  test(`A02-F-${201 + index} 이름 색 ${index}번(${entry.color}) → 테마 글자색+그림자 스타일`, () => {
    const style = resolvePlayerListNicknameStyle({ color: entry.color })
    assert.equal(style.color, entry.color)
    assert.equal(style.textShadow, THEME_TEXT_SHADOW)
  })
})

test("A02-F-211 색 없는 카드 → 이름판 plain 표시만 (테마 스타일 없음)", () => {
  const { container } = RTL.render(card({ nickname: "기본" }))
  const plate = plainPlatesIn(container)[0]
  assert.ok(plate)
  assert.equal(plate.textContent, "기본")
  assert.equal(plate.style.backgroundColor, "")
})

test("A02-F-212 10명 판 화면 → 카드 10장 모두 plain 이름판 안에 닉네임", async () => {
  const seats = seatCode("J2D2G2W2C2", { gameTag: "band" })
  const me = seats[0]
  installSocket()
  loginAs(me)
  RTL.act(() => { useInGameStore.getState().setGamePayload(buildGameStarted(seats, me, { gameId: nextGameId("band") })) })
  renderInGamePage()
  await dismissOverlays()
  const plates = plainPlatesIn(document.body)
  const names = plates.map((el) => el.textContent)
  for (const seat of seats) assert.ok(names.includes(seat.nickname), `${seat.nickname} 이름판에 없음`)
  seats.forEach((seat, i) => {
    const plate = plates.find((el) => el.textContent === seat.nickname)
    assert.equal(plate.style.color, rgbText(INGAME_PLAYER_THEME_PALETTE[i].color), seat.nickname)
    assert.equal(plate.style.backgroundColor, "", seat.nickname)
    assert.ok(plate.style.textShadow, seat.nickname)
  })
})

test("A02-F-213 짙은 남색 카드(9번)·흰 카드(0번) → 각각 테마 글자색만(플레이트 배경 없음)", () => {
  const { container: navy } = RTL.render(card({ nickname: "주원", theme: resolveInGamePlayerTheme(9) }))
  assert.equal(plainPlatesIn(navy)[0].style.color, rgbText(INGAME_PLAYER_THEME_PALETTE[9].color))
  assert.equal(plainPlatesIn(navy)[0].style.backgroundColor, "")
  const { container: white } = RTL.render(card({ nickname: "민수", theme: resolveInGamePlayerTheme(0) }))
  assert.equal(plainPlatesIn(white)[0].style.color, rgbText(INGAME_PLAYER_THEME_PALETTE[0].color))
  assert.equal(plainPlatesIn(white)[0].style.backgroundColor, "")
})

test("A02-F-214 죽은 사람 카드·8자 닉네임·동료 표시 → 이름은 plain 이름판 하나, 줄임표로 잘림", () => {
  const nickname = "가나다라마바사아"
  const { container } = RTL.render(card({
    nickname, theme: resolveInGamePlayerTheme(4), status: INGAME_PLAYER_STATUS.DEAD, allyLabel: "동료 의사",
  }))
  const plates = plainPlatesIn(container)
  assert.equal(plates.length, 1)
  assert.equal(plates[0].textContent, nickname)
  assert.match(plates[0].className, /\boverflow-hidden\b/)
  assert.equal(plates[0].style.backgroundColor, "")
  assert.ok(container.querySelector("[data-ingame-ally-badge]"), "동료 표시 그대로")
})

function card(props) {
  return h(InGamePlayerCard, { portraitSrc: null, ...props })
}