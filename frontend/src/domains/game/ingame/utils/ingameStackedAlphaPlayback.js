// 위아래로 쌓은 투명 영상 재생 도우미: 타이머·프레임 끄기, 합쳐 그리기, 소리 맞추기, 캔버스 모양
// 암살 영상 훅(useNightSuccessKillVideo)·영상 창(PC InGameNightSuccessKillVideo, 모바일 KillVideo)이 사용 (lifetime = 재생 한 번의 기록)

import { KILL_REVEAL_VIDEO_INNER_CLASS } from "../constants/ingameKillReveal.js"

// 추방 영상 80% 상자 안에서 꽉 맞출 때 여유 비율 (상자 자체가 이미 80%)
export const KILL_REVEAL_SLOT_FILL = 1

// 합친 그림 캔버스 모양 (살해 연출 래퍼 안에서 object-contain)
export const STACKED_CANVAS_CLASS = KILL_REVEAL_VIDEO_INNER_CLASS

// 원본 영상은 숨기고 캔버스에 합친 그림만 보여 줌
export const HIDDEN_VIDEO_STYLE = Object.freeze({ display: "none" })

const STACKED_ALPHA_VERT = `
attribute vec2 a_pos;
varying vec2 v_uv;
void main() {
  v_uv = vec2((a_pos.x + 1.0) * 0.5, (1.0 - a_pos.y) * 0.5);
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`

const STACKED_ALPHA_FRAG = `
precision mediump float;
uniform sampler2D u_frame;
varying vec2 v_uv;
void main() {
  vec2 colorUv = vec2(v_uv.x, v_uv.y * 0.5);
  vec2 maskUv = vec2(v_uv.x, 0.5 + v_uv.y * 0.5);
  vec3 rgb = texture2D(u_frame, colorUv).rgb;
  vec3 mask = texture2D(u_frame, maskUv).rgb;
  float alpha = (mask.r + mask.g + mask.b) / 3.0;
  gl_FragColor = vec4(rgb, alpha);
}
`

// 재생 감시 타이머 끄기
export function cancelPlaybackWatchdog(lifetime) {
  if (!lifetime || lifetime.watchdogId === null || lifetime.watchdogId === undefined) return
  clearTimeout(lifetime.watchdogId)
  lifetime.watchdogId = null
}

// 프레임 반복 끄기 (영상 프레임 콜백이면 그걸로, 아니면 애니메이션 프레임으로 끔)
export function cancelFrameLoop(lifetime, video) {
  if (!lifetime || lifetime.frameHandle === null || lifetime.frameHandle === undefined) return
  const handle = lifetime.frameHandle
  const kind = lifetime.frameKind
  lifetime.frameHandle = null
  if (kind === "video-frame" && video && typeof video.cancelVideoFrameCallback === "function") {
    try {
      video.cancelVideoFrameCallback(handle)
    } catch {
      // 프레임 콜백 끄기 실패는 무시함 (이미 끝난 콜백일 수 있음)
    }
    return
  }
  if (typeof cancelAnimationFrame === "function") {
    try {
      cancelAnimationFrame(handle)
    } catch {
      // 애니메이션 프레임 끄기 실패는 무시함
    }
  }
}

// 브라우저가 자동 재생을 막았을 때의 거절인지
export function isAutoplayBlockedRejection(err) {
  return err !== null && typeof err === "object" && err.name === "NotAllowedError"
}

function compileShader(gl, type, source) {
  if (!gl || typeof gl.createShader !== "function") return null
  const shader = gl.createShader(type)
  if (!shader) return null
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader)
    return null
  }
  return shader
}

function createStackedAlphaGlRenderer(displayCanvas) {
  let gl
  try {
    gl = displayCanvas.getContext("webgl", {
      alpha: true,
      premultipliedAlpha: false,
      antialias: false,
      depth: false,
      stencil: false,
    })
  } catch {
    return null
  }
  if (!gl || typeof gl.createProgram !== "function") return null

  try {
    const vert = compileShader(gl, gl.VERTEX_SHADER, STACKED_ALPHA_VERT)
    const frag = compileShader(gl, gl.FRAGMENT_SHADER, STACKED_ALPHA_FRAG)
    if (!vert || !frag) return null

    const program = gl.createProgram()
    if (!program) return null
    gl.attachShader(program, vert)
    gl.attachShader(program, frag)
    gl.linkProgram(program)
    gl.deleteShader(vert)
    gl.deleteShader(frag)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program)
      return null
    }

    const posLoc = gl.getAttribLocation(program, "a_pos")
    const texLoc = gl.getUniformLocation(program, "u_frame")
    if (posLoc < 0 || texLoc === null) {
      gl.deleteProgram(program)
      return null
    }

    const buffer = gl.createBuffer()
    const texture = gl.createTexture()
    if (!buffer || !texture) {
      gl.deleteProgram(program)
      return null
    }

    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW,
    )

    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)

    gl.useProgram(program)
    gl.enableVertexAttribArray(posLoc)
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0)
    gl.uniform1i(texLoc, 0)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)

    return {
      gl,
      program,
      buffer,
      texture,
      posLoc,
      texLoc,
      surfaceWidth: 0,
      surfaceHeight: 0,
    }
  } catch {
    return null
  }
}

// 보이는 캔버스에 GPU 합성(가능하면) 또는 CPU 합성용 버퍼 준비
export function initStackedAlphaDisplay(lifetime, displayCanvas) {
  lifetime.displayCanvas = displayCanvas
  lifetime.glRenderer = createStackedAlphaGlRenderer(displayCanvas)
  if (lifetime.glRenderer) {
    lifetime.displayCtx = null
    lifetime.workCanvas = null
    lifetime.workCtx = null
    return true
  }

  const displayCtx = displayCanvas.getContext("2d")
  const workCanvas = document.createElement("canvas")
  const workCtx = workCanvas.getContext("2d", { willReadFrequently: true })
  if (!displayCtx || !workCtx) return false

  lifetime.displayCtx = displayCtx
  lifetime.workCanvas = workCanvas
  lifetime.workCtx = workCtx
  return true
}

function ensureCpuComposeBuffers(lifetime, width, halfHeight) {
  if (lifetime.composeWidth === width && lifetime.composeHalfHeight === halfHeight) return

  lifetime.composeWidth = width
  lifetime.composeHalfHeight = halfHeight

  const { workCanvas, workCtx, displayCanvas, displayCtx } = lifetime
  workCanvas.width = width
  workCanvas.height = halfHeight * 2
  displayCanvas.width = width
  displayCanvas.height = halfHeight
  lifetime.outImage = displayCtx.createImageData(width, halfHeight)
}

function ensureGlSurface(renderer, width, halfHeight) {
  if (renderer.surfaceWidth === width && renderer.surfaceHeight === halfHeight) return
  renderer.surfaceWidth = width
  renderer.surfaceHeight = halfHeight
  const { gl } = renderer
  gl.viewport(0, 0, width, halfHeight)
}

function drawStackedFrameGl(lifetime, width, halfHeight, onError) {
  const video = lifetime.video
  const renderer = lifetime.glRenderer
  if (!renderer) {
    onError()
    return
  }
  try {
    const { gl, texture } = renderer
    ensureGlSurface(renderer, width, halfHeight)
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.drawArrays(gl.TRIANGLES, 0, 6)
  } catch {
    onError()
  }
}

function drawStackedFrameCpu(lifetime, width, halfHeight, onError) {
  const video = lifetime.video
  const { workCanvas, workCtx, displayCanvas, displayCtx } = lifetime
  if (!workCanvas || !workCtx || !displayCanvas || !displayCtx) {
    onError()
    return
  }
  try {
    ensureCpuComposeBuffers(lifetime, width, halfHeight)
    workCtx.drawImage(video, 0, 0, width, halfHeight * 2)
    const colorImage = workCtx.getImageData(0, 0, width, halfHeight)
    const maskImage = workCtx.getImageData(0, halfHeight, width, halfHeight)
    composeStackedAlphaInto(colorImage.data, maskImage.data, lifetime.outImage.data)
    displayCtx.putImageData(lifetime.outImage, 0, 0)
  } catch {
    onError()
  }
}

// 합성 결과(비트맵) 크기 → 화면에 그릴 CSS px (추방 영상 80% 박스와 같은 의도)
export function computeKillRevealCanvasCssSize(
  bitmapWidth,
  bitmapHeight,
  viewportWidth,
  viewportHeight,
  fillRatio = KILL_REVEAL_SLOT_FILL,
) {
  if (!(bitmapWidth > 0) || !(bitmapHeight > 0) || !(viewportWidth > 0) || !(viewportHeight > 0)) {
    return { width: 0, height: 0 }
  }
  const maxW = viewportWidth * fillRatio
  const maxH = viewportHeight * fillRatio
  const scale = Math.min(maxW / bitmapWidth, maxH / bitmapHeight)
  return {
    width: Math.max(1, Math.round(bitmapWidth * scale)),
    height: Math.max(1, Math.round(bitmapHeight * scale)),
  }
}

function readViewportSize() {
  if (typeof window === "undefined") return { width: 1280, height: 800 }
  return { width: window.innerWidth, height: window.innerHeight }
}

// object-contain만으로는 캔버스 intrinsic이 없어 300×150 등으로 눌릴 수 있음 → px로 명시
export function layoutKillRevealCanvas(
  canvas,
  bitmapWidth,
  bitmapHeight,
  viewport = null,
  fillRatio = KILL_REVEAL_SLOT_FILL,
) {
  if (!canvas || !(bitmapWidth > 0) || !(bitmapHeight > 0)) return
  const { width: vw, height: vh } = viewport ?? readViewportSize()
  const { width, height } = computeKillRevealCanvasCssSize(
    bitmapWidth,
    bitmapHeight,
    vw,
    vh,
    fillRatio,
  )
  if (width <= 0 || height <= 0) return
  const tag = `${width}x${height}`
  if (canvas.dataset.killRevealLayout === tag) return
  canvas.dataset.killRevealLayout = tag
  canvas.style.width = `${width}px`
  canvas.style.height = `${height}px`
  canvas.style.maxWidth = "100%"
  canvas.style.maxHeight = "100%"
}

// stacked 캔버스는 <video>처럼 intrinsic이 없어 80% 래퍼가 비어 있음 → 추방 연출과 같은 상자 크기 부여
export function sizeKillRevealVideoSlot(slotEl) {
  if (!slotEl || typeof window === "undefined") return
  const w = Math.max(1, Math.floor(window.innerWidth * 0.8))
  const h = Math.max(1, Math.floor(window.innerHeight * 0.8))
  slotEl.style.boxSizing = "border-box"
  slotEl.style.width = `${w}px`
  slotEl.style.height = `${h}px`
}

export function layoutKillRevealCanvasInSlot(canvas, bitmapWidth, bitmapHeight) {
  if (!canvas || !(bitmapWidth > 0) || !(bitmapHeight > 0)) return
  const slot = canvas.parentElement
  if (slot) {
    let boxW = slot.clientWidth
    let boxH = slot.clientHeight
    if (boxW < 2 || boxH < 2) {
      sizeKillRevealVideoSlot(slot)
      boxW = slot.clientWidth
      boxH = slot.clientHeight
    }
    if (boxW >= 2 && boxH >= 2) {
      layoutKillRevealCanvas(
        canvas,
        bitmapWidth,
        bitmapHeight,
        { width: boxW, height: boxH },
        KILL_REVEAL_SLOT_FILL,
      )
      return
    }
  }
  const { width: vw, height: vh } = readViewportSize()
  layoutKillRevealCanvas(
    canvas,
    bitmapWidth,
    bitmapHeight,
    { width: Math.floor(vw * 0.8), height: Math.floor(vh * 0.8) },
    KILL_REVEAL_SLOT_FILL,
  )
}

function syncKillRevealCanvasLayout(lifetime, width, halfHeight) {
  lifetime.bitmapWidth = width
  lifetime.bitmapHeight = halfHeight
  layoutKillRevealCanvasInSlot(lifetime.displayCanvas, width, halfHeight)
}

// 지금 프레임 한 장: 위 절반(색)과 아래 절반(마스크)을 합쳐 화면 캔버스에 그림
// 아직 그릴 준비가 안 됐으면 넘어가고, 높이가 홀수거나 캔버스가 없거나 그리다 터지면 onError
export function drawStackedFrame(lifetime, onError) {
  const video = lifetime.video
  if (!video) return
  const width = video.videoWidth
  const height = video.videoHeight
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return
  if (!Number.isFinite(video.readyState) || video.readyState < 2) return
  if (height % 2 !== 0) {
    onError()
    return
  }
  const halfHeight = height / 2
  if (!lifetime.displayCanvas) {
    onError()
    return
  }
  syncKillRevealCanvasLayout(lifetime, width, halfHeight)

  if (lifetime.glRenderer) {
    drawStackedFrameGl(lifetime, width, halfHeight, onError)
    return
  }
  drawStackedFrameCpu(lifetime, width, halfHeight, onError)
}

// 효과음 설정을 영상에 맞춤 (먼저 음소거로 두고 바꿈, 실패하면 음소거만이라도)
// 음소거조차 못 하면 false
export function applyMixToVideo(video, mix, forceMuted) {
  if (!video) return true
  try {
    video.muted = true
    video.volume = mix.gain
    video.muted = forceMuted ? true : mix.muted
    return true
  } catch {
    try {
      video.muted = true
      return true
    } catch {
      return false
    }
  }
}

// 색 픽셀에 가림 픽셀 밝기 평균을 투명도로 넣어 outPixels에 씀 (배열 없으면 새로 만듦)
export function composeStackedAlphaInto(colorPixels, maskPixels, outPixels = null) {
  if (colorPixels === null || maskPixels === null || colorPixels === undefined || maskPixels === undefined) {
    throw new TypeError("composeStackedAlphaInto: colorPixels와 maskPixels는 모두 있어야 한다")
  }
  if (colorPixels.length !== maskPixels.length) {
    throw new RangeError("composeStackedAlphaInto: colorPixels와 maskPixels의 길이가 같아야 한다")
  }
  if (colorPixels.length % 4 !== 0) {
    throw new RangeError("composeStackedAlphaInto: 픽셀 배열 길이는 4(RGBA)의 배수여야 한다")
  }

  const result = outPixels && outPixels.length === colorPixels.length
    ? outPixels
    : new Uint8ClampedArray(colorPixels.length)

  for (let i = 0; i < colorPixels.length; i += 4) {
    result[i] = colorPixels[i]
    result[i + 1] = colorPixels[i + 1]
    result[i + 2] = colorPixels[i + 2]
    result[i + 3] = Math.round((maskPixels[i] + maskPixels[i + 1] + maskPixels[i + 2]) / 3)
  }
  return result
}

// 색 픽셀에 가림 픽셀 밝기 평균을 투명도로 넣어 한 장으로 합침
export function composeStackedAlpha(colorPixels, maskPixels) {
  return composeStackedAlphaInto(colorPixels, maskPixels)
}