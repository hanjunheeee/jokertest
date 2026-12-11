// 살해 연출 캔버스 CSS 크기 계산 (1280×1440 stacked → 화면 1280×720, 뷰포트 80% 안에 맞춤)
import test from "node:test"
import assert from "node:assert/strict"
import {
  computeKillRevealCanvasCssSize,
  layoutKillRevealCanvas,
} from "../../src/domains/game/ingame/utils/ingameStackedAlphaPlayback.js"
import { KILL_REVEAL_SLOT_FILL } from "../../src/domains/game/ingame/utils/ingameStackedAlphaPlayback.js"

test("살해 캔버스: 1280×720을 추방과 같은 80% 상자(800×640) 안에 넣으면 비율 유지", () => {
  const { width, height } = computeKillRevealCanvasCssSize(1280, 720, 800, 640, KILL_REVEAL_SLOT_FILL)
  assert.ok(width <= 800 && height <= 640)
  assert.ok(Math.abs(width / height - 1280 / 720) < 0.02)
  assert.equal(width, 800)
  assert.equal(height, 450)
})

test("layoutKillRevealCanvas: style 픽셀과 data-kill-reveal-layout 설정", () => {
  const canvas = { style: {}, dataset: {} }
  layoutKillRevealCanvas(canvas, 1280, 720, { width: 800, height: 640 }, KILL_REVEAL_SLOT_FILL)
  assert.equal(canvas.style.width, "800px")
  assert.equal(canvas.style.height, "450px")
  assert.equal(canvas.dataset.killRevealLayout, "800x450")
})