// 인게임 채팅 입력 줄 올리기(useKeyboardLift) 시험: iOS식 키보드에서 입력 줄 아래 끝이 키보드 바로 위에 오고, 두 번 올리지 않음
// iOS는 보이는 칸이 줄 때 resize·scroll 알림이 한꺼번에 옴 → 그리기 전에 두 번 재도 올림 값이 그대로여야 함 (예전엔 2배로 올라 가로 화면 위로 나감)
// 목록 A18 모바일 A18-M-041~046 (돌리기: frontend-mobile 폴더에서 node --test tests/a18-keyboard-lift.test.js)
import "./helpers/mobileLoader.mjs"
import { act, React, render } from "./helpers/dom.mjs"
import { test, afterEach, beforeEach } from "node:test"
import assert from "node:assert/strict"

const { useKeyboardLift } = await import("@m/domains/game/ingame/hooks/chat/useKeyboardLift.js")

// jsdom은 배치를 안 해서 보이는 칸(visualViewport)을 직접 흉내
const viewport = new window.EventTarget()
viewport.height = 375
viewport.offsetTop = 0
Object.defineProperty(window, "visualViewport", { configurable: true, value: viewport })

// 입력 줄 흉내: Composer처럼 올림 값을 translateY로 붙임, 자리(아래 끝)는 원래 자리 - 지금 붙은 translateY
let place = { baseBottom: 319, height: 75 }
function Bar() {
  const ref = React.useRef(null)
  const lift = useKeyboardLift(ref)
  return React.createElement("div", {
    ref,
    "data-bar": "",
    style: lift > 0 ? { transform: `translateY(-${lift}px)` } : undefined,
  })
}

function appliedLift(el) {
  const m = /translateY\(-(\d+)px\)/.exec(el.style.transform)
  return m ? Number(m[1]) : 0
}

let view = null
let bar = null

function mount(baseBottom, layoutHeight) {
  place = { baseBottom, height: 75 }
  viewport.height = layoutHeight
  viewport.offsetTop = 0
  view = render(React.createElement(Bar))
  bar = view.container.querySelector("[data-bar]")
  bar.getBoundingClientRect = () => {
    const bottom = place.baseBottom - appliedLift(bar)
    return { top: bottom - place.height, bottom, left: 0, right: 100, width: 100, height: place.height, x: 0, y: bottom - place.height }
  }
  // 첫 재기는 자리 흉내를 붙이기 전이라 다시 잼 (키보드 없음 → 0)
  act(() => viewport.dispatchEvent(new window.Event("resize")))
}

// iOS식: 화면은 그대로, 보이는 칸만 줄고(키보드) 위로 밀림(pan), resize·scroll 이 한꺼번에 (그리기 전에 둘 다 옴)
function ios(layoutHeight, keyboard, pan = 0) {
  act(() => {
    viewport.height = layoutHeight - keyboard
    viewport.offsetTop = pan
    viewport.dispatchEvent(new window.Event("resize"))
    viewport.dispatchEvent(new window.Event("scroll"))
  })
}

const bottomOf = () => Math.round(bar.getBoundingClientRect().bottom)

beforeEach(() => {
  view = null
  bar = null
})

afterEach(() => {
  view?.unmount()
  document.body.replaceChildren()
})

test("A18-M-041 가로 판 화면(812×375) iOS식 키보드 190: 입력 줄 아래 끝이 키보드 바로 위(185), 올림 134 (두 번 올려 268 아님)", () => {
  mount(319, 375)
  assert.equal(appliedLift(bar), 0)
  ios(375, 190)
  assert.equal(appliedLift(bar), 134)
  assert.equal(bottomOf(), 185)
  ios(375, 0)
  assert.equal(appliedLift(bar), 0)
  assert.equal(bottomOf(), 319)
})

test("A18-M-042 세로(375×812) iOS식 키보드 320: 바닥 입력 줄이 키보드 바로 위(492), 올림 320 (640 아님)", () => {
  mount(812, 812)
  ios(812, 320)
  assert.equal(appliedLift(bar), 320)
  assert.equal(bottomOf(), 492)
})

test("A18-M-043 그리기 전 같은 알림이 여러 번 와도 올림 값이 커지지 않음", () => {
  mount(319, 375)
  act(() => {
    viewport.height = 185
    for (let i = 0; i < 4; i += 1) {
      viewport.dispatchEvent(new window.Event("resize"))
      viewport.dispatchEvent(new window.Event("scroll"))
    }
  })
  assert.equal(appliedLift(bar), 134)
  // 그린 뒤 다시 재도 그대로 (흔들림 없음)
  act(() => viewport.dispatchEvent(new window.Event("scroll")))
  assert.equal(appliedLift(bar), 134)
  assert.equal(bottomOf(), 185)
})

test("A18-M-044 알림이 따로따로(그린 뒤) 와도 같은 값", () => {
  mount(319, 375)
  act(() => {
    viewport.height = 185
    viewport.dispatchEvent(new window.Event("resize"))
  })
  act(() => viewport.dispatchEvent(new window.Event("scroll")))
  assert.equal(appliedLift(bar), 134)
  assert.equal(bottomOf(), 185)
})

test("A18-M-045 사파리가 보이는 칸을 아래로 민 만큼(pan) 덜 올림, 키보드 높이 바뀌면 다시 맞춤", () => {
  mount(812, 812)
  ios(812, 320, 100)
  // 보이는 칸 아래 끝 = 100 + 492 = 592 → 812 - 592 = 220
  assert.equal(appliedLift(bar), 220)
  assert.equal(bottomOf(), 592)
  // 추천 줄이 붙어 키보드가 커짐
  ios(812, 360, 100)
  assert.equal(appliedLift(bar), 260)
  assert.equal(bottomOf(), 552)
})

test("A18-M-046 안드로이드식(화면 자체가 줄어 입력 줄도 같이 올라옴)·키보드 없음은 0", () => {
  mount(812, 812)
  assert.equal(appliedLift(bar), 0)
  // 화면이 320 줄면 입력 줄 원래 자리도 492로 올라옴
  act(() => {
    place.baseBottom = 492
    viewport.height = 492
    viewport.dispatchEvent(new window.Event("resize"))
  })
  assert.equal(appliedLift(bar), 0)
  assert.equal(bottomOf(), 492)
})
