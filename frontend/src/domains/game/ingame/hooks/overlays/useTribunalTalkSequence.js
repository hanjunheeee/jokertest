// 재판 입장 연출 단계: 등장 → 잠시 유지 → 카드·문구 퇴장 → onDismiss
// InGameTribunalTalkPresentation·모바일 TribunalTalkPresentation이 씀
import { useEffect, useState } from "react"
import { INTRO_HOLD_MS } from "../../constants/tribunalPresentation/ingameTribunalPresentationLayout.js"

export const TRIBUNAL_TALK_EXIT_MS = 520

/** @typedef {'idle' | 'enter' | 'exit'} TribunalTalkSequencePhase */

function pickStartPhase(open, defendantId, reducedMotion) {
  return open && defendantId && !reducedMotion ? "enter" : "idle"
}

export function useTribunalTalkSequence({ open, defendantId, reducedMotion, onDismiss }) {
  /** @type {[TribunalTalkSequencePhase, (p: TribunalTalkSequencePhase) => void]} */
  const [phase, setPhase] = useState(() => pickStartPhase(open, defendantId, reducedMotion))

  const [seen, setSeen] = useState({ open, defendantId, reducedMotion, onDismiss })
  if (seen.open !== open || seen.defendantId !== defendantId
    || seen.reducedMotion !== reducedMotion || seen.onDismiss !== onDismiss) {
    setSeen({ open, defendantId, reducedMotion, onDismiss })
    setPhase(pickStartPhase(open, defendantId, reducedMotion))
  }

  useEffect(() => {
    if (!open || !defendantId) return undefined

    if (reducedMotion) {
      onDismiss?.()
      return undefined
    }

    const exitTimer = window.setTimeout(() => setPhase("exit"), INTRO_HOLD_MS)
    const doneTimer = window.setTimeout(() => {
      setPhase("idle")
      onDismiss?.()
    }, INTRO_HOLD_MS + TRIBUNAL_TALK_EXIT_MS)

    return () => {
      window.clearTimeout(exitTimer)
      window.clearTimeout(doneTimer)
    }
  }, [open, defendantId, reducedMotion, onDismiss])

  return phase
}