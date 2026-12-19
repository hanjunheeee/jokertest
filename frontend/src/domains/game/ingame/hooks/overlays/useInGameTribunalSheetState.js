// PC 재판: 입장 연출(한 번) → 닫힘 → 시간바 아래 단추로 최후의 변론 시트 다시 열기
import { useCallback, useMemo, useState } from "react"
import { useInGameStore } from "../../store/ingameStore.js"
import { selectTribunalActive } from "../../utils/selectTribunalActive.js"
import { resolveTribunalDefendant } from "../../utils/resolveTribunalDefendant.js"
import { useInGamePlayerSessionContext } from "../../components/InGamePlayerSessionContext.js"
export function useInGameTribunalSheetState({ externalOverlayOpen = false }) {
  const active = useInGameStore((s) => selectTribunalActive(s.state))
  const defendantUuid = useInGameStore((s) => s.state?.tribunal?.defendantUuid ?? null)
  const { getPlayerById } = useInGamePlayerSessionContext()
  const rosterPlayers = useInGameStore((s) => s.state?.players ?? null)
  const defendant = useMemo(
    () => (active && defendantUuid
      ? resolveTribunalDefendant(defendantUuid, { getPlayerById, rosterPlayers })
      : null),
    [active, defendantUuid, getPlayerById, rosterPlayers],
  )

  const [tribunalDismissed, setTribunalDismissed] = useState(false)
  const [tribunalSheetOpen, setTribunalSheetOpen] = useState(false)
  const tribunalKey = `${active}:${defendant?.id ?? null}`
  const [seenTribunalKey, setSeenTribunalKey] = useState(tribunalKey)

  if (seenTribunalKey !== tribunalKey) {
    setSeenTribunalKey(tribunalKey)
    setTribunalDismissed(false)
    setTribunalSheetOpen(false)
  }

  const tribunalIntroOpen = active && !tribunalDismissed
  if (externalOverlayOpen && tribunalSheetOpen) setTribunalSheetOpen(false)

  const dismissTribunalIntro = useCallback(() => setTribunalDismissed(true), [])
  const openTribunalSheet = useCallback(() => setTribunalSheetOpen(true), [])
  const closeTribunalSheet = useCallback(() => setTribunalSheetOpen(false), [])

  return {
    active,
    defendant,
    tribunalDismissed,
    tribunalIntroOpen,
    tribunalSheetOpen,
    showTribunalOpenButton: active && tribunalDismissed,
    blocksPlaySurface: tribunalIntroOpen,
    tribunalCoversBoardChat: tribunalSheetOpen,
    dismissTribunalIntro,
    openTribunalSheet,
    closeTribunalSheet,
  }
}