// stacked-alpha 픽셀 합성 시험 (CPU 경로 도우미)
import test from "node:test"
import assert from "node:assert/strict"
import {
  composeStackedAlpha,
  composeStackedAlphaInto,
} from "../../src/domains/game/ingame/utils/ingameStackedAlphaPlayback.js"

test("stacked-alpha: 마스크 밝기 평균을 알파로 넣음", () => {
  const color = new Uint8ClampedArray([10, 20, 30, 255, 0, 0, 0, 0])
  const mask = new Uint8ClampedArray([90, 90, 90, 0, 30, 60, 90, 0])
  const out = composeStackedAlpha(color, mask)
  assert.deepEqual(Array.from(out), [10, 20, 30, 90, 0, 0, 0, 60])
})

test("stacked-alpha: 출력 배열을 넘기면 같은 배열에 덮어씀", () => {
  const color = new Uint8ClampedArray([1, 2, 3, 0])
  const mask = new Uint8ClampedArray([3, 6, 9, 0])
  const reused = new Uint8ClampedArray(4)
  const out = composeStackedAlphaInto(color, mask, reused)
  assert.equal(out, reused)
  assert.deepEqual(Array.from(reused), [1, 2, 3, 6])
})