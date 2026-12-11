// 암살 영상 재생 훅: 재생·감시 타이머·프레임 합치기·소리 맞추기, 끝나면 결과를 한 번만 알림
// 낮 시작 연출의 영상 창(PC InGameNightSuccessKillVideo, 모바일 KillVideo)이 사용 (재생 기록 하나를 모든 단계가 같이 고쳐 써서 한 파일에 둠)
import { useCallback, useEffect, useRef, useState } from "react"
import { getSfxMix, subscribeSfxMix } from "../../../../shared/hooks/useSfxRuntime.js"
import {
  applyMixToVideo,
  cancelFrameLoop,
  cancelPlaybackWatchdog,
  drawStackedFrame,
  initStackedAlphaDisplay,
  isAutoplayBlockedRejection,
  layoutKillRevealCanvasInSlot,
  sizeKillRevealVideoSlot,
} from "../utils/ingameStackedAlphaPlayback.js"
import { INGAME_KILL_REVEAL_FALLBACK_TIMEOUT_MS } from "../constants/ingameKillReveal.js"

// 영상·캔버스 ref, 재생 상태와 끝·오류·건너뛰기·다시 재생 손잡이
export function useNightSuccessKillVideo({ eventId, src, finish }) {
  const videoRef = useRef(null)
  const canvasRef = useRef(null)
  // 상태는 사건·영상 열쇠와 같이 둠 (열쇠가 바뀌면 그리는 즉시 loading으로 봄)
  const playbackKey = `${eventId}|${src}`
  const [statusEntry, setStatusEntry] = useState({ key: playbackKey, value: "loading" })
  const status = statusEntry.key === playbackKey ? statusEntry.value : "loading"
  const playbackKeyRef = useRef(playbackKey)
  const setStatus = useCallback((next) => {
    const key = playbackKeyRef.current
    setStatusEntry((prev) => {
      const prevValue = prev.key === key ? prev.value : "loading"
      const value = typeof next === "function" ? next(prevValue) : next
      if (prev.key === key && prev.value === value) return prev
      return { key, value }
    })
  }, [])
  // 지금 재생 기록 (옛 기록의 콜백은 이것과 비교해 버림)
  const attemptRef = useRef(null)
  // 끝 알림은 늘 최신 것을 부름 (다시 연결로 finish가 바뀌어도 영상을 처음부터 다시 틀지 않기)
  const finishRef = useRef(finish)
  useEffect(() => {
    finishRef.current = finish
  }, [finish])

  // 재생 한 번에 결과는 한 번만 (타이머·프레임 반복도 같이 끔)
  const settleOnce = useCallback((lifetime, outcome, nextStatus) => {
    if (!lifetime || lifetime.settled) return
    lifetime.settled = true
    cancelPlaybackWatchdog(lifetime)
    cancelFrameLoop(lifetime, lifetime.video)
    if (nextStatus) setStatus(nextStatus)
    finishRef.current(outcome)
  }, [setStatus])

  // 프레임 하나 합쳐 그리기 (못 그리면 오류로 끝)
  const composeFrame = useCallback((lifetime) => {
    drawStackedFrame(lifetime, () => settleOnce(lifetime, "ERROR", "error"))
  }, [settleOnce])

  // 다음 프레임 예약 (영상 프레임 콜백이 있으면 그걸, 없으면 애니메이션 프레임)
  const scheduleFrame = useCallback((lifetime) => {
    const schedule = () => {
      if (!lifetime.alive || lifetime.settled) return
      const video = lifetime.video
      const step = (_now, metadata) => {
        lifetime.frameHandle = null
        if (attemptRef.current !== lifetime || !lifetime.alive || lifetime.settled) return
        const video = lifetime.video
        if (lifetime.frameKind === "raf" && video) {
          const mediaTime = metadata?.mediaTime ?? video.currentTime
          if (
            lifetime.lastComposedMediaTime === mediaTime
            && Number.isFinite(video.readyState)
            && video.readyState >= 2
          ) {
            schedule()
            return
          }
          lifetime.lastComposedMediaTime = mediaTime
        } else if (metadata && Number.isFinite(metadata.mediaTime)) {
          lifetime.lastComposedMediaTime = metadata.mediaTime
        }
        composeFrame(lifetime)
        if (!lifetime.alive || lifetime.settled) return
        schedule()
      }
      if (video && typeof video.requestVideoFrameCallback === "function") {
        lifetime.frameKind = "video-frame"
        lifetime.frameHandle = video.requestVideoFrameCallback(step)
      } else if (typeof requestAnimationFrame === "function") {
        lifetime.frameKind = "raf"
        lifetime.frameHandle = requestAnimationFrame(step)
      }
    }
    schedule()
  }, [composeFrame])

  // 재생 시도: 감시 타이머 걸고 소리 맞춰 재생 (시도마다 세대 올려 옛 시도 응답 버림)
  const runPlayback = useCallback(function runAttempt(lifetime, { retry = false } = {}) {
    if (lifetime.settled) return

    const generation = lifetime.generation + 1
    lifetime.generation = generation
    const isCurrentAttempt = () =>
      attemptRef.current === lifetime && lifetime.alive && lifetime.generation === generation

    // 시간 안에 안 끝나면 첫 시도는 건너뛰기 버튼, 다시 시도면 오류로 끝냄
    cancelPlaybackWatchdog(lifetime)
    lifetime.watchdogId = setTimeout(() => {
      if (!isCurrentAttempt()) return
      lifetime.watchdogId = null
      if (retry) {
        settleOnce(lifetime, "ERROR", "error")
        return
      }
      setStatus((prev) => (prev === "loading" || prev === "playing" ? "watchdog" : prev))
    }, INGAME_KILL_REVEAL_FALLBACK_TIMEOUT_MS)

    // 영상 노드가 없으면 감시 타이머에 맡김
    const video = videoRef.current
    if (!video) return

    // 효과음 설정대로 소리 맞춤 (한 번 소리 끈 뒤엔 계속 끔, 못 맞추면 오류로 끝)
    const mix = getSfxMix()
    const forceMuted = lifetime.silentLatch || mix.muted
    if (!applyMixToVideo(video, mix, forceMuted)) {
      settleOnce(lifetime, "ERROR", "error")
      return
    }
    const attemptWasMuted = forceMuted

    // 재생 실패: 자동 재생 막힘이면 소리 끄고 한 번 더, 또 막히면 다시 재생 화면, 그 밖엔 오류
    const reportFailure = (err) => {
      if (!isCurrentAttempt()) return
      cancelPlaybackWatchdog(lifetime)
      if (isAutoplayBlockedRejection(err)) {
        if (!attemptWasMuted && !lifetime.silentLatch) {
          lifetime.silentLatch = true
          runAttempt(lifetime)
          return
        }
        setStatus("retry")
        return
      }
      settleOnce(lifetime, "ERROR", "error")
    }

    // play가 바로 던져도 실패로 봄, 재생이 시작되면 playing으로
    let playResult
    try {
      playResult = video.play?.()
    } catch (err) {
      reportFailure(err)
      return
    }
    if (playResult && typeof playResult.then === "function") {
      playResult.then(() => {
        if (isCurrentAttempt()) setStatus((prev) => (prev === "loading" ? "playing" : prev))
      }, reportFailure)
    }
  }, [settleOnce, setStatus])

  // 사건·영상이 바뀔 때마다 새 재생 기록으로 처음부터 (상태는 열쇠가 바뀌어 loading, 캔버스 준비는 이번 틱 뒤에)
  useEffect(() => {
    const lifetime = {
      alive: true, generation: 0, watchdogId: null, silentLatch: false, settled: false,
      frameHandle: null, frameKind: null, lastComposedMediaTime: null,
      glRenderer: null, workCanvas: null, workCtx: null,
      displayCanvas: null, displayCtx: null, video: null,
    }
    attemptRef.current = lifetime
    playbackKeyRef.current = playbackKey

    const video = videoRef.current
    lifetime.video = video
    if (video) {
      try {
        video.pause()
        video.currentTime = 0
      } catch {
        // 영상 멈춤·되감기 실패는 무시함 (아직 불러오는 중일 수 있음)
      }
    }

    const applyLayoutFromVideo = () => {
      const v = videoRef.current
      const canvas = canvasRef.current
      if (!v || !canvas || !lifetime.alive) return
      const fullH = v.videoHeight
      const w = v.videoWidth
      if (!(w > 0 && fullH > 0 && fullH % 2 === 0)) return
      const halfH = fullH / 2
      lifetime.bitmapWidth = w
      lifetime.bitmapHeight = halfH
      layoutKillRevealCanvasInSlot(canvas, w, halfH)
    }

    const onViewportResize = () => {
      if (!lifetime.alive || !lifetime.bitmapWidth || !lifetime.bitmapHeight || !lifetime.displayCanvas) return
      const slot = lifetime.displayCanvas.parentElement
      if (slot) sizeKillRevealVideoSlot(slot)
      lifetime.displayCanvas.dataset.killRevealLayout = ""
      layoutKillRevealCanvasInSlot(
        lifetime.displayCanvas,
        lifetime.bitmapWidth,
        lifetime.bitmapHeight,
      )
    }

    let resizeObserver = null
    if (typeof window !== "undefined") {
      window.addEventListener("resize", onViewportResize)
    }
    if (video) video.addEventListener("loadedmetadata", applyLayoutFromVideo)

    // 보이는 캔버스·작업 캔버스 준비 뒤 재생과 프레임 반복 시작 (캔버스 못 얻으면 오류로 끝)
    let scheduled = true
    queueMicrotask(() => {
      if (!scheduled) return
      try {
        const displayCanvas = canvasRef.current
        if (!displayCanvas || !initStackedAlphaDisplay(lifetime, displayCanvas)) {
          settleOnce(lifetime, "ERROR", "error")
          return
        }
        const slot = displayCanvas.parentElement
        if (slot) sizeKillRevealVideoSlot(slot)
        if (typeof ResizeObserver === "function" && slot) {
          resizeObserver = new ResizeObserver(() => {
            if (!lifetime.alive || !lifetime.bitmapWidth || !lifetime.bitmapHeight) return
            displayCanvas.dataset.killRevealLayout = ""
            layoutKillRevealCanvasInSlot(displayCanvas, lifetime.bitmapWidth, lifetime.bitmapHeight)
          })
          resizeObserver.observe(slot)
        }
        applyLayoutFromVideo()
      } catch {
        settleOnce(lifetime, "ERROR", "error")
        return
      }
      runPlayback(lifetime)
      if (!lifetime.settled) scheduleFrame(lifetime)
    })

    // 화면 빠지거나 사건 바뀌면 이 기록 끝내고 타이머·프레임·영상 멈춤
    return () => {
      scheduled = false
      lifetime.alive = false
      if (video) video.removeEventListener("loadedmetadata", applyLayoutFromVideo)
      if (typeof window !== "undefined") window.removeEventListener("resize", onViewportResize)
      resizeObserver?.disconnect?.()
      cancelPlaybackWatchdog(lifetime)
      cancelFrameLoop(lifetime, lifetime.video)
      try {
        videoRef.current?.pause?.()
      } catch {
        // 정리 중 멈춤 실패는 무시함
      }
    }
  }, [playbackKey, runPlayback, scheduleFrame, settleOnce])

  // 재생 중 효과음 설정이 바뀌면 다시 시작하지 않고 소리만 맞춤
  useEffect(() => {
    const unsubscribe = subscribeSfxMix((mix) => {
      const lifetime = attemptRef.current
      const video = videoRef.current
      if (!video || !lifetime || !lifetime.alive) return
      const forceMuted = lifetime.silentLatch || mix.muted
      if (!applyMixToVideo(video, mix, forceMuted)) {
        settleOnce(lifetime, "ERROR", "error")
      }
    })
    return unsubscribe
  }, [settleOnce])

  // 영상 끝·오류·건너뛰기는 결과로 끝냄, 다시 재생은 같은 기록으로 한 번 더 (끝났으면 무시)
  const handleEnded = () => settleOnce(attemptRef.current, "COMPLETED")
  const handleError = () => settleOnce(attemptRef.current, "ERROR", "error")
  const handleSkip = () => settleOnce(attemptRef.current, "SKIPPED")
  const handleRetry = () => {
    const lifetime = attemptRef.current
    if (!lifetime || !lifetime.alive || lifetime.settled) return
    setStatus("loading")
    runPlayback(lifetime, { retry: true })
  }

  return { videoRef, canvasRef, status, handleEnded, handleError, handleSkip, handleRetry }
}
