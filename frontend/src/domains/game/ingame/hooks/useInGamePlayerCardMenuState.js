// 플레이어 카드 메뉴 상태 (Provider가 한 번만 부름)
import { useCallback, useContext, useEffect, useRef, useState, useSyncExternalStore } from "react"
import { InGameActionContext } from "../context/InGameActionContext.jsx"
import { useInGamePlayerSessionContext } from "../components/InGamePlayerSessionContext.js"
import {
  getIdentityScopeVersion,
  subscribeIdentityScope,
  useInGameStore,
} from "../store/ingameStore.js"
import { useAuthStore } from "../../../auth/store/auth.store.js"
import { getDayVoteRound } from "../utils/dayVoteRound.js"
import { buildInGamePlayerCardMenuItems } from "../utils/playerCardMenu.js"
import { selectItem } from "./cardMenu/selectItem.js"
import { useMenuDismiss } from "./cardMenu/useMenuDismiss.js"
import { usePendingSubmit } from "./cardMenu/usePendingSubmit.js"

export function useInGamePlayerCardMenuState() {
  const ctx = useContext(InGameActionContext)
  const { localPlayerId } = useInGamePlayerSessionContext()

  const gameId = useInGameStore((s) => s.gameId)
  const authUuid = useAuthStore((s) => s.user?.uuid ?? null)
  const identityGeneration = useAuthStore((s) => s.identityGeneration ?? null)
  const identityScopeVersion = useSyncExternalStore(
    subscribeIdentityScope, getIdentityScopeVersion, getIdentityScopeVersion,
  )

  const [openPlayerId, setOpenPlayerId] = useState(null)
  const [, setPendingTick] = useState(0)

  const openPlayerIdRef = useRef(null)
  const generationRef = useRef(0)
  const pendingRef = useRef(null)
  const lockRef = useRef(false)
  const consumedRef = useRef(null)
  const requestIdRef = useRef(0)
  const anchorsRef = useRef(new Map())
  const menuRef = useRef(null)
  const latestContextRef = useRef(null)
  const localPlayerIdRef = useRef(null)
  const mountedRef = useRef(true)
  const r = {
    openPlayerIdRef, generationRef, pendingRef, lockRef, consumedRef,
    requestIdRef, latestContextRef, localPlayerIdRef, mountedRef,
  }

  // eslint-disable-next-line react-hooks/refs -- getItems가 렌더 중 최신 컨텍스트를 읽음
  latestContextRef.current = ctx
  // eslint-disable-next-line react-hooks/refs
  localPlayerIdRef.current = localPlayerId
  // eslint-disable-next-line react-hooks/refs
  openPlayerIdRef.current = openPlayerId

  const gameState = ctx?.gameState ?? null
  const phase = gameState?.phase ?? null
  const dayPhase = ctx?.dayPhase ?? null
  const dayIndex = gameState?.dayIndex ?? null
  const dayVoteRound = getDayVoteRound(gameState)
  const nightTurnRole = ctx?.nightTurnRole ?? null
  const interactionBlocked = Boolean(ctx?.interactionBlocked)
  const isGameEnded = phase === "ENDED"

  const cancelPending = useCallback(() => {
    pendingRef.current = null
    lockRef.current = false
  }, [])

  const closeMenu = useCallback(() => {
    generationRef.current += 1
    cancelPending()
    if (openPlayerIdRef.current === null) return
    openPlayerIdRef.current = null
    setOpenPlayerId(null)
  }, [cancelPending])

  const openMenu = useCallback((playerId) => {
    const live = latestContextRef.current
    if (!live) return
    if (typeof playerId !== "string" || playerId.length === 0) return
    if (live.interactionBlocked) return
    if (live.gameState?.phase === "ENDED") return
    if (buildInGamePlayerCardMenuItems(live, playerId, localPlayerIdRef.current).length === 0) return
    if (openPlayerIdRef.current === playerId) {
      closeMenu()
      return
    }
    cancelPending()
    generationRef.current += 1
    openPlayerIdRef.current = playerId
    setOpenPlayerId(playerId)
  }, [cancelPending, closeMenu])

  const runSelect = useCallback((targetId, kind, generation) => {
    selectItem(r, {
      targetId,
      kind,
      generation,
      closeMenu,
      bumpPending: () => setPendingTick((tick) => tick + 1),
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [closeMenu])

  const runRosterSelect = useCallback((targetId, kind) => {
    selectItem(r, {
      targetId,
      kind,
      generation: generationRef.current,
      closeMenu,
      bumpPending: () => setPendingTick((tick) => tick + 1),
      fromRoster: true,
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [closeMenu])

  const getItems = useCallback((playerId) => {
    const live = latestContextRef.current
    const generation = generationRef.current
    return buildInGamePlayerCardMenuItems(live, playerId, localPlayerIdRef.current).map((entry) => ({
      ...entry,
      onSelect: () => runSelect(playerId, entry.kind, generation),
    }))
  }, [runSelect])

  const registerAnchor = useCallback((playerId, node) => {
    if (node === null || node === undefined) {
      anchorsRef.current.delete(playerId)
      return
    }
    anchorsRef.current.set(playerId, node)
  }, [])

  const isOpen = useCallback((playerId) => openPlayerId === playerId, [openPlayerId])

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      generationRef.current += 1
      pendingRef.current = null
      lockRef.current = false
    }
  }, [])

  const scopeKey = [
    gameId, authUuid, identityGeneration, identityScopeVersion,
    phase, dayPhase, dayIndex, dayVoteRound, nightTurnRole,
    interactionBlocked, isGameEnded,
  ].join("|")
  const previousScopeKeyRef = useRef(scopeKey)
  useEffect(() => {
    if (previousScopeKeyRef.current === scopeKey) return
    previousScopeKeyRef.current = scopeKey
    closeMenu()
  }, [scopeKey, closeMenu])

  useMenuDismiss(openPlayerId, { menuRef, anchorsRef, closeMenu })
  usePendingSubmit(r, { cancelPending, closeMenu })

  return {
    openPlayerId,
    isOpen,
    openMenu,
    closeMenu,
    getItems,
    registerAnchor,
    menuRef,
    runRosterSelect,
  }
}