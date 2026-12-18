// 판 진행 이벤트 손잡이 (판 끝·대기방 추방·방·계정·이모지·연결 상태): 판 정리·화면 이동·캐시·말풍선·끊김 표시
// 판 진행 이벤트 훅이 구독 붙일 때마다 새로 만듦 (끊김 때는 판 정리 안 함, 판 정리는 판 끝·나가기·판 없음 응답만, 판 안 추방은 기능을 뺌)
import { useMatchingStore, isCurrentRoomKickEvent } from "../../../matching/store/matchingStore.js"
import { ROOM_MESSAGES } from "../../../matching/constants/roomMessages.js"
import { markKickNoticeShown } from "../../../matching/utils/kickNotice.js"
import { useInGameStore } from "../../store/ingameStore.js"
import { useInGameEmojiBubbleStore } from "../../store/inGameEmojiBubble.store.js"
import { createGameEndedHandler, createSessionEndFinalizer } from "../../utils/sessionEnd.js"
import { currentAccountId, refreshCaches, isRegistrationScopeCurrent } from "./scope.js"
import { traceMatchingFlow } from "../../../matching/debug/matchingFlowTrace.js"

// 사건 모양 검사용 (배열·null 빼고 객체만)
const isPlainObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value)

// 판 정리: 판·방 비우고 멀티 화면으로
export function buildFinalizer(navigate) {
  return createSessionEndFinalizer({
    clearGame: () => useInGameStore.getState().clearGame(),
    clearRoom: () => useMatchingStore.getState().clearRoom(),
    navigate,
  })
}

// registered: 구독을 붙인 때의 수신 범위 (판 끝·대기방 추방·캐시는 범위 대신 판 id·계정으로 거름)
export function createRoomHandlers(registered, navigate) {
  const isCurrent = () => isRegistrationScopeCurrent(registered)

  // 지금 판이 끝나면 정리
  const gameEnded = createGameEndedHandler({
    getCurrentGameId: () => useInGameStore.getState().gameId,
    finalize: buildFinalizer(navigate),
    shouldFinalize: () => {
      const path = window.location.pathname
      return path === "/ingame" || path === "/gameresult"
    },
    onIgnore: (payload) => {
      traceMatchingFlow("game_ended_ignored_off_ingame", {
        gameId: payload?.gameId,
        path: window.location.pathname,
      })
    },
  })

  // 내가 지금 방에서 추방됨: 방 비우고, 판에도 없으면 멀티 화면으로
  // 안내를 띄우면 서버에 받았다고 답함(ack) → 서버가 기억한 추방 안내를 지워 다시 붙어도 두 번 안 뜸
  const roomKicked = (payload, ack) => {
    if (!isPlainObject(payload)) return
    const accountId = currentAccountId()
    if (accountId === null || payload.targetUuid !== accountId) return
    if (!isCurrentRoomKickEvent(useMatchingStore.getState(), payload)) return
    if (typeof ack === "function") {
      try { ack({ ok: true }) } catch { /* 답 보내기 실패는 무시 (다시 붙으면 방 확인이 안내를 받음, 같은 추방은 아래 기록으로 안 겹침) */ }
    }
    markKickNoticeShown(payload)
    useMatchingStore.getState().setMatchingLobbyNotice(ROOM_MESSAGES.ROOM_KICKED)
    useMatchingStore.getState().clearRoom()
    if (useInGameStore.getState().gameId !== null) return
    navigate("/multiplay", { replace: true })
  }

  // 서버가 계정 캐시를 버리라고 함
  const cacheInvalidated = (payload) => {
    if (!isPlainObject(payload)) return
    refreshCaches(payload.scopes, { invalidate: true })
  }

  // 지금 판 이모지 말풍선 띄우기
  const emojiShown = (payload) => {
    if (!isCurrent()) return
    if (!isPlainObject(payload)) return
    const currentGameId = useInGameStore.getState().gameId
    if (typeof currentGameId !== "string" || currentGameId.length === 0) return
    if (payload.gameId !== currentGameId) return
    if (typeof payload.uuid !== "string" || payload.uuid.length === 0) return
    if (typeof payload.itemId !== "string" || payload.itemId.length === 0) return
    useInGameEmojiBubbleStore.getState().setActiveEmoji(payload.uuid, payload.itemId, payload.sentAt)
  }

  // 다른 사람 끊김·다시 붙음: 명단 연결 상태만 바꿈 (카드 "연결 끊김"·모바일 시스템 줄이 따라감)
  const playerConnectionChanged = (payload) => {
    if (!isCurrent()) return
    useInGameStore.getState().applyPlayerConnectionChanged(payload)
  }

  return { gameEnded, roomKicked, cacheInvalidated, emojiShown, playerConnectionChanged }
}
