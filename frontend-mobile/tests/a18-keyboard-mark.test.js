// 모바일 화면 키보드 표시 시험: 키보드가 올라온 동안만 <html data-keyboard>·높이 값이 붙고 내려가면 남지 않음
// 안드로이드식(화면 높이가 줄어듦)·iOS식(보이는 칸만 줄어듦)·빠르게 올렸다 내림·칸 옮김·돌림·화면 옮김·초점 칸 지워짐·주소창 들썩임·키보드 안 뜨는 칸
// 목록 A18 모바일 A18-M-023~031 (돌리기: frontend-mobile 폴더에서 node --test tests/a18-keyboard-mark.test.js)
import "./helpers/mobileLoader.mjs"
import { act, renderHook } from "./helpers/dom.mjs"
import { test, afterEach, beforeEach } from "node:test"
import assert from "node:assert/strict"

// jsdom 것을 node 전역으로 (useKeyboardOpen이 씀)
globalThis.MutationObserver ??= window.MutationObserver
const { useKeyboardMark, useKeyboardOpen } = await import("@m/shared/hooks/useKeyboardMark.js")

const root = document.documentElement
// jsdom은 배치를 안 해서 화면 크기·보이는 칸을 직접 흉내 (폰 세로 375×812)
const screen = { width: 375, height: 812 }
const viewport = new window.EventTarget()
viewport.height = 812
viewport.offsetTop = 0
Object.defineProperty(window, "visualViewport", { configurable: true, value: viewport })
Object.defineProperty(root, "clientHeight", { configurable: true, get: () => screen.height })
Object.defineProperty(window, "innerWidth", { configurable: true, get: () => screen.width })
Object.defineProperty(window, "innerHeight", { configurable: true, get: () => screen.height })

let hook = null
let scrolled = []

// 글 칸 하나 붙이고 초점 (scrollIntoView 부른 것 기록)
function field(type = "text") {
  const el = document.createElement(type === "textarea" ? "textarea" : "input")
  if (type !== "textarea") el.type = type
  el.scrollIntoView = (options) => scrolled.push({ el, options })
  document.body.appendChild(el)
  return el
}

function focus(el) {
  act(() => el.focus())
}

// 안드로이드식: 화면 높이 자체가 줄어듦 → 창 resize
function android(keyboard) {
  act(() => {
    screen.height = 812 - keyboard
    viewport.height = screen.height
    window.dispatchEvent(new window.Event("resize"))
    viewport.dispatchEvent(new window.Event("resize"))
  })
}

// iOS식: 화면은 그대로, 보이는 칸만 줄고(키보드) 위로 밀림(pan)
function ios(keyboard, pan = 0) {
  act(() => {
    viewport.height = screen.height - keyboard
    viewport.offsetTop = pan
    viewport.dispatchEvent(new window.Event("resize"))
    viewport.dispatchEvent(new window.Event("scroll"))
  })
}

const mark = () => ({
  kind: root.dataset.keyboard ?? null,
  inset: root.style.getPropertyValue("--keyboard-inset"),
  top: root.style.getPropertyValue("--keyboard-top"),
})
const NONE = { kind: null, inset: "", top: "" }

const nextFrame = () => new Promise((resolve) => setTimeout(resolve, 40))

beforeEach(() => {
  screen.width = 375
  screen.height = 812
  viewport.height = 812
  viewport.offsetTop = 0
  scrolled = []
  hook = renderHook((pathname) => useKeyboardMark(pathname), "/login")
})

afterEach(() => {
  hook?.unmount()
  hook = null
  document.activeElement?.blur?.()
  document.body.replaceChildren()
})

test("A18-M-023 iOS식 키보드: 보이는 칸이 줄면 cover + 덮인 높이·위 밀림 값, 내리면 표시·값 다 지움", () => {
  focus(field())
  ios(320)
  assert.deepEqual(mark(), { kind: "cover", inset: "320px", top: "0px" })
  // 사파리가 칸을 아래로 밀면 덮인 바닥은 줄고 위가 안 보임
  ios(320, 100)
  assert.deepEqual(mark(), { kind: "cover", inset: "220px", top: "100px" })
  ios(0)
  assert.deepEqual(mark(), NONE)
})

test("A18-M-024 안드로이드식 키보드: 화면 높이가 줄면 shrink(덮인 높이 0), 원래대로면 지움", () => {
  focus(field("textarea"))
  android(300)
  assert.deepEqual(mark(), { kind: "shrink", inset: "0px", top: "0px" })
  android(0)
  assert.deepEqual(mark(), NONE)
})

test("A18-M-025 키보드 없이 초점만(하드웨어 키보드)·주소창 들썩임(60px)·키보드 안 뜨는 칸(체크·단추)엔 표시 없음 → 화면 그대로", () => {
  const text = field()
  focus(text)
  assert.deepEqual(mark(), NONE)
  android(60)
  assert.deepEqual(mark(), NONE)
  android(0)
  for (const type of ["checkbox", "radio", "button", "submit", "range"]) {
    focus(field(type))
    android(300)
    assert.deepEqual(mark(), NONE, `${type} 칸`)
    android(0)
  }
  // 초점이 없을 때 창만 줄어든 것(가로 창 크기 바꿈 등)도 아님
  act(() => document.activeElement.blur())
  ios(320)
  assert.deepEqual(mark(), NONE)
})

test("A18-M-026 키보드를 빠르게 30번 올렸다 내림 → 내린 채 끝나면 표시·값이 남지 않고, 올린 채 끝나면 마지막 값", () => {
  focus(field())
  for (let i = 0; i < 30; i += 1) {
    if (i % 2) android(280 + i)
    else ios(300 + i, i % 3)
    android(0)
    ios(0)
  }
  assert.deepEqual(mark(), NONE)
  for (let i = 0; i < 15; i += 1) {
    ios(300)
    ios(0)
  }
  ios(333, 7)
  assert.deepEqual(mark(), { kind: "cover", inset: "326px", top: "7px" })
})

test("A18-M-027 키보드 올린 채 다른 칸으로 옮김(안드로이드) → 표시 그대로 + 새 칸을 보이는 곳으로 굴림", async () => {
  const first = field()
  const second = field("textarea")
  focus(first)
  android(300)
  assert.equal(mark().kind, "shrink")
  await nextFrame()
  assert.ok(scrolled.some((call) => call.el === first), "열릴 때 첫 칸을 굴려 보여야 함")
  scrolled = []
  focus(second)
  assert.equal(mark().kind, "shrink")
  await nextFrame()
  assert.ok(scrolled.some((call) => call.el === second && call.options?.block === "nearest"), "옮긴 칸을 굴려 보여야 함")
})

test("A18-M-028 키보드 올린 채 화면 돌림 → iOS식은 새 크기로 다시 잼, 내리면 지움", () => {
  focus(field())
  ios(320)
  act(() => {
    screen.width = 812
    screen.height = 375
  })
  ios(190)
  assert.deepEqual(mark(), { kind: "cover", inset: "190px", top: "0px" })
  ios(0)
  assert.deepEqual(mark(), NONE)
})

test("A18-M-029 키보드 올린 채 화면 옮김(초점 칸이 지워짐, 알림 없음) → 표시가 남지 않음", () => {
  const input = field()
  focus(input)
  ios(320)
  assert.equal(mark().kind, "cover")
  // 창·화면이 사라지며 칸이 지워짐 → 브라우저는 초점 빠짐 알림을 안 보냄
  input.remove()
  hook.rerender("/lobby")
  assert.deepEqual(mark(), NONE)
})

test("A18-M-030 키보드 올린 채 틀이 내려감(화면 틀 정리) → 표시·값 지움, 그 뒤 키보드 움직임에도 안 붙음", () => {
  focus(field())
  android(300)
  hook.unmount()
  hook = null
  assert.deepEqual(mark(), NONE)
  ios(320)
  android(250)
  assert.deepEqual(mark(), NONE)
})

test("A18-M-031 useKeyboardOpen은 직접 안 재고 <html> 표시만 따라감 (붙으면 true, 떼면 false)", async () => {
  const open = renderHook(() => useKeyboardOpen())
  // 표시 바뀜은 MutationObserver가 작은 일로 알려 줌 → 한 번 기다림
  const settle = () => act(async () => { await Promise.resolve() })
  try {
    assert.equal(open.result.current, false)
    focus(field())
    ios(320)
    await settle()
    assert.equal(open.result.current, true)
    ios(0)
    await settle()
    assert.equal(open.result.current, false)
  } finally {
    open.unmount()
  }
})
