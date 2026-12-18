// 대기방 화면 훅: 방·강퇴·친구 초대·설정 편집 훅을 묶어 화면 값으로 돌려줌
// GameMatchingPage가 씀(모바일도 같음), 판 끝나고 같은 방으로 돌아와도 처음 만든 방과 같은 길
import { useCallback, useEffect, useState } from "react"
import { useLocation, useNavigate } from "react-router-dom"
import { useMatchingRoom } from "./useMatchingRoom"
import { useMatchingRoomKick } from "./useMatchingRoomKick.js"
import { useMatchingFriendInvite } from "./useMatchingFriendInvite.js"
import { useSettingsEdit } from "./useSettingsEdit.js"
import { useMatchingStore } from "../store/matchingStore"
import { useInGameStore } from "@/domains/game/ingame/store/ingameStore.js"
import { useAuthStore } from "@/domains/auth/store/auth.store"
import { buildSlots } from "../utils/chunkPlayerSlots.js"
import { leaveRoom } from "../socket/room.js"
import { getSocket } from "@/shared/socket/socketClient.js"
import { canSend } from "../utils/request.js"
import { resolveMinStartPlayers, startNotReadyMessage, startShortageMessage } from "../constants/gameStartMessages.js"
import { traceMatchingFlow } from "../debug/matchingFlowTrace.js"
import { navigateToInGameFromMatching } from "../utils/navigateToInGame.js"
import { hasCurrentInGame, shouldLeaveMatchingForInGame } from "../utils/shouldLeaveMatchingForInGame.js"
import { matchingRoomExitMessage, shouldForceMatchingLobbyExit } from "../utils/matchingRoomExit.js"
import { canStayOnMatchingPage as resolveCanStayOnMatchingPage } from "../utils/canStayOnMatchingPage.js"
import { useMatchingBrowserBack } from "./useMatchingBrowserBack.js"

// 판 끝 뒤 방장 자리를 비워 둔 동안 자리 아래 안내 (방장 없으면 시작·설정·추방 단추도 아무에게 안 보임)
const HOST_SEAT_RESERVED_MESSAGE =
  "방장 자리를 비워 두었습니다. 지난 판 방장이 오지 않으면 먼저 들어온 사람이 방장이 됩니다."

// 시작 단추가 꺼진 까닭 글 고르기 (방장만, 없으면 null)
// 예: 정원 8에 3명 → "정원 8명이 모두 모여야 시작할 수 있습니다. (지금 3명)", 5명 중 3명 준비 → "모두 준비해야 시작할 수 있습니다. (준비 3/5)"
function pickStartLockedReason({ isHost, lacksPlayers, someoneNotReady, partyCount, readyCount, minStartPlayers }) {
  if (!isHost) return null
  if (lacksPlayers) return startShortageMessage(partyCount, minStartPlayers)
  if (someoneNotReady) return startNotReadyMessage(readyCount, partyCount)
  return null
}

// 대기방 화면 값·동작 묶음
export function useMatchingPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const myUuid = useAuthStore((s) => s.user?.uuid)

  const [uiVisible, setUiVisible] = useState(false)

  const [roomCodeOpen, setRoomCodeOpen] = useState(false)

  const {
    isInRoom, players, roomId, roomCode, hostUuid, canStart, clearRoom,
    accessType, settings, settingsVersion, title, minPlayers, roomLocalTrustUntil, roomRevision,
  } = useMatchingStore()
  // 방장·내 준비 여부는 방 상태에서 계산
  const isHost = isInRoom && myUuid === hostUuid
  const myPlayer = players.find((player) => player.uuid === myUuid)
  const isReady = Boolean(myPlayer?.isReady)

  // 판이 이미 시작됐으면 대기방에서 인게임으로 넘김 (game_started·구독·ACK 보충이 같은 길)
  const inGameId = useInGameStore((s) => s.gameId)
  const inGameState = useInGameStore((s) => s.state)
  const goInGameFromMatching = useCallback((source = "matching_page") => {
    const { gameId, state } = useInGameStore.getState()
    if (!shouldLeaveMatchingForInGame(gameId, state)) return
    navigateToInGameFromMatching(navigate, { gameId, source })
  }, [navigate])

  // 방 목록으로 나감 (나간 까닭 글은 silent가 아니면 알림)
  const exitToMultiplay = useCallback((meta) => {
    useMatchingStore.getState().suppressRoomRecover()
    if (useMatchingStore.getState().isInRoom) clearRoom()
    const message = meta?.silent ? null : matchingRoomExitMessage(meta)
    if (message) window.alert(message)
    traceMatchingFlow("navigate_multiplay", meta ?? { reason: "exit_matching" })
    navigate("/multiplay", { replace: true })
  }, [navigate, clearRoom])

  // 방 값 없이 들어왔으면(새로고침·주소 바로 입력) 첫 방 확인 답이 올 때까지 머묾 (판 끝 뒤 파티 방 기다림은 없앤 쪽)
  // 서버는 끊긴 뒤 15초 안에 get_current_room을 물어야 자리를 남김 → 바로 목록으로 가면 방 확인을 못 물어 자리를 잃음
  // 방 확인이 방을 넣거나(setRoom) 비우면(clearRoom) 방 반영 횟수가 올라 기다림 끝 (방 없음이면 그때 목록으로)
  const [entryRoomRevision] = useState(() => {
    const matching = useMatchingStore.getState()
    return matching.isInRoom ? null : matching.roomRevision
  })
  const awaitingEntryRoomCheck = entryRoomRevision !== null && roomRevision === entryRoomRevision
  const canStayOnMatchingPage = resolveCanStayOnMatchingPage({
    awaiting: awaitingEntryRoomCheck, isInRoom, roomId, players, myUuid, roomLocalTrustUntil,
  })

  // 방이 사라지면 목록으로, 판 id가 있으면 인게임으로
  const handleRoomDeleted = useCallback((meta) => {
    traceMatchingFlow("matching_page_room_deleted", {
      ...meta,
      inGameId: useInGameStore.getState().gameId,
    })
    const forceLobby = shouldForceMatchingLobbyExit(meta)
    const { gameId: activeGameId, state: activeState } = useInGameStore.getState()
    if (shouldLeaveMatchingForInGame(activeGameId, activeState)) {
      traceMatchingFlow("matching_page_room_deleted_goto_ingame", { inGameId: activeGameId })
      goInGameFromMatching()
      return
    }
    const trustUntil = meta?.trustUntil ?? useMatchingStore.getState().roomLocalTrustUntil
    if (!forceLobby && trustUntil > Date.now()) {
      traceMatchingFlow("block_navigate_multiplay", { reason: "local_trust", meta })
      return
    }
    exitToMultiplay(meta)
  }, [goInGameFromMatching, exitToMultiplay])
  const handleGameStarted = useCallback((payload) => {
    traceMatchingFlow("matching_page_on_game_started", {
      gameId: payload?.gameId ?? useInGameStore.getState().gameId,
      reactPathname: location.pathname,
      historyPathname: typeof window !== "undefined" ? window.location.pathname : "",
    })
    goInGameFromMatching()
  }, [goInGameFromMatching, location.pathname])

  // game_started 직후 navigate가 누락돼도 판이 생기면 대기방에서 인게임으로 넘김
  useEffect(() => {
    if (!shouldLeaveMatchingForInGame(inGameId, inGameState)) return
    if (location.pathname !== "/game-matching") return
    goInGameFromMatching()
  }, [inGameId, inGameState, location.pathname, goInGameFromMatching])

  // setGamePayload는 렌더 전에 올 수 있어 구독으로 즉시 이동
  useEffect(() => {
    let prevGameId = useInGameStore.getState().gameId
    return useInGameStore.subscribe((state) => {
      const nextGameId = state.gameId
      if (nextGameId === prevGameId) return
      prevGameId = nextGameId
      if (!shouldLeaveMatchingForInGame(nextGameId, state.state)) return
      if (window.location.pathname !== "/game-matching") return
      goInGameFromMatching()
    })
  }, [goInGameFromMatching])

  // 방 확인·방송·요청
  const {
    deleteRoom, isDeleting, startGame, setReady, isStarting, isSettingReady, isRoomVerified, roomSyncStatus,
    saveRoomSettings, verifyRoomSettingsResult, isSavingSettings, hasPendingSettingsResult, settingsError,
    settingsResultNotice, dismissSettingsResultNotice,
    startBlockedMessage, dismissStartBlockedMessage,
  } = useMatchingRoom({
    onRoomDeleted: handleRoomDeleted,
    onGameStarted: handleGameStarted,
  })

  // 방에 안 앉았는데 대기방 URL만 남은 경우 멀티플레이로 (퇴장·삭제 후 화면 고착 방지)
  // 판이 시작됐으면 안 나감: game_started가 방을 비우고 인게임 이동을 거는데, 라우터 주소 반영(transition)보다
  // 방 비움 그리기가 먼저 와서 여기서 목록 이동이 인게임 이동을 덮어씀 (화면도 판이 있으면 인게임으로 보냄)
  // 판이 곧바로 끝나도(시작 직후 광대 나감 등 ENDED) 안 나감: 그 판 결과 화면 이동이 뒤따름
  // (대기방에 남은 끝난 판은 아래 처음 한 번 정리가 지워서 그 뒤엔 다시 나감)
  const activeInGame = hasCurrentInGame(inGameId, inGameState)
  useEffect(() => {
    if (canStayOnMatchingPage || activeInGame) return
    if (location.pathname !== "/game-matching") return
    if (roomLocalTrustUntil > Date.now()) return
    traceMatchingFlow("matching_page_orphan_exit", {
      roomLocalTrustUntil,
      isInRoom,
      roomId,
      partyCount: players.length,
    })
    exitToMultiplay({ reason: "orphan_matching", silent: true })
  }, [
    canStayOnMatchingPage, activeInGame, location.pathname, roomLocalTrustUntil,
    isInRoom, roomId, players.length, exitToMultiplay,
  ])

  // 판이 끝났는데 인게임 상태만 남아 있으면 대기방에서 정리 (game_ended는 이 경로에선 안 밀어줌)
  useEffect(() => {
    const { gameId, state } = useInGameStore.getState()
    if (typeof gameId === "string" && gameId.length > 0 && state?.phase === "ENDED") {
      useInGameStore.getState().clearGame()
    }
  }, [])

  // 강퇴 (방 확인 끝나야 가능, 줄 "추방"이 바로 강퇴)
  const {
    canKick, isKickHost, kickLockedReason, kickModalOpen, openKickModal, closeKickModal,
    kickTargets, kickPendingTarget, kickStatus, kickErrorCode, isKicking, canLookupKickResult, isAwaitingKickResolution,
    requestKickConfirm, lookupKickResult,
  } = useMatchingRoomKick({ isRoomVerified, roomSyncStatus })

  // 친구 초대 (방에 있을 때만)
  const {
    canOpenFriendInvite,
    friendInviteModalOpen,
    openFriendInviteModal,
    closeFriendInviteModal,
    inviteFriends,
    invitingIds,
    inviteFriend,
    friendInviteError,
  } = useMatchingFriendInvite({
    roomId: isInRoom ? roomId : null,
    isRoomVerified,
  })

  // 설정 편집 (방장·방 확인 끝·결과 확인 대기 없음일 때만)
  const {
    settingsOpen, openSettings, closeSettings, canEditSettings,
    settingsForm, settingsFormResetKey, submitSettings,
  } = useSettingsEdit({
    isInRoom, isHost, isRoomVerified, roomId, accessType, settings, settingsVersion,
    hasPendingSettingsResult, saveRoomSettings,
  })

  // 첫 그림 다음 프레임에 화면 드러냄
  useEffect(() => {
    const frame = requestAnimationFrame(() => setUiVisible(true))
    return () => cancelAnimationFrame(frame)
  }, [])

  // 뒤로: 방장은 방 삭제와 같음(양피지 확인·delete_room), 참가자는 나가기
  // 방장이라도 연결이 없으면 예전처럼 나가기 (삭제는 연결 없으면 알림만 띄우고 멈춰서 방을 못 나갔음, 2026-12-17)
  const handleBack = useCallback(() => {
    if (isHost && canSend(getSocket())) {
      void deleteRoom()
      return
    }
    useMatchingStore.getState().suppressRoomRecover()
    leaveRoom()
    exitToMultiplay({ reason: "user_back", silent: true })
  }, [isHost, deleteRoom, exitToMultiplay])

  // 브라우저·폰 뒤로 가기: 방에 앉아 있으면 대기방에 머물고 위 «뒤로»와 같은 길 (판이 시작됐으면 인게임 이동에 맡김)
  // 방장 = 삭제 확인 창, 손님 = 확인 없이 나가기 → 방 목록 (앞 화면이 코드 입력이어도 서버 자리가 안 남게, 2026-12-18)
  // 방 밖(방이 사라짐·추방으로 비워짐)은 안 막음
  useMatchingBrowserBack({
    isHost,
    isGuest: isInRoom && !isHost,
    isInGame: shouldLeaveMatchingForInGame(inGameId, inGameState),
    onBack: handleBack,
  })

  // 준비 누르면 지금과 반대로 요청
  const toggleReady = () => setReady(!isReady)

  // 자리 목록 (판 끝 뒤 방장 자리를 비워 둔 방이면 맨 앞에 "방장 자리" 칸), 방장 자리 안내 문구
  const hostSeatReserved = isInRoom && !hostUuid
  const slots = buildSlots({ isInRoom, players, hostSeatReserved })
  // 인원 수는 실제 방 사람만 셈 (방 밖 미리보기 가짜 자리·방장 자리 칸은 안 셈)
  const partyCount = isInRoom ? players.length : 0
  // 정원(방 설정의 maxPlayers)과 방 이름, 값이 없으면 null → 화면이 그 글을 안 그림
  const maxPlayers = settings?.maxPlayers
  const partyMax = isInRoom && Number.isInteger(maxPlayers) && maxPlayers > 0 ? maxPlayers : null
  const roomTitle = isInRoom && typeof title === "string" && title.trim().length > 0 ? title.trim() : null

  const waitingMessage = hostSeatReserved ? HOST_SEAT_RESERVED_MESSAGE : ""

  // 방장의 시작 단추를 미리 끄는 까닭 글 (눌러야 서버 거절 글로 알던 것을 누르기 전에 알게, 서버 거절은 그대로 있음)
  // 인원 모자람이 먼저, 그다음 준비 안 됨 (서버 규칙: 방장까지 전원 준비)
  // 준비 쪽은 서버가 준 canStart가 거짓이고 명단에도 준비 안 한 사람이 보일 때만 끔
  // → canStart가 거짓인데 명단은 전원 준비(역할 구성 안 맞음·입장 처리 중·값이 낡음)면 안 끄고 서버 거절 글에 맡김
  const readyCount = players.filter((player) => player?.isReady === true).length
  // 시작 인원은 서버가 방 값에 실어 보낸 값 (= 정원, 없거나 이상하면 5명)
  const minStartPlayers = resolveMinStartPlayers(minPlayers)
  const lacksPlayers = minStartPlayers !== null && partyCount < minStartPlayers
  const someoneNotReady = canStart !== true && readyCount < partyCount
  const startLockedReason = pickStartLockedReason({ isHost, lacksPlayers, someoneNotReady, partyCount, readyCount, minStartPlayers })

  // 방 코드는 확인된 방에서만 보여 줌
  const canViewRoomCode = isInRoom && isRoomVerified
  const displayRoomCode = canViewRoomCode ? roomCode : null
  // 볼 자격을 잃으면 창도 닫음 (되찾아도 저절로 다시 안 열리게)
  if (roomCodeOpen && !canViewRoomCode) setRoomCodeOpen(false)

  // 화면에 넘길 값 (canViewRoomCode·roomId·canStart·room* 셋은 페이지가 안 씀)
  return {
    canStayOnMatchingPage,
    uiVisible,
    waitingMessage,
    roomCodeOpen: roomCodeOpen && canViewRoomCode,
    canViewRoomCode,
    openRoomCode: () => { if (canViewRoomCode) setRoomCodeOpen(true) },
    closeRoomCode: () => setRoomCodeOpen(false),
    slots,
    roomId: isInRoom ? roomId : null,
    roomCode: displayRoomCode,
    partyCount,
    partyMax,
    roomTitle,
    isHost,
    isReady,
    isSettingReady,
    toggleReady,
    canStart,
    startLockedReason,
    isStarting,
    // 방에 있고 확인까지 끝났을 때만 확인됨 (확인 전엔 준비 버튼 잠기게, FE-031)
    isRoomVerified: isInRoom && isRoomVerified,
    startGame,
    deleteRoom,
    isDeleting,
    startBlockedMessage,
    dismissStartBlockedMessage,
    handleBack,
    settingsOpen,
    openSettings,
    closeSettings,
    canEditSettings,
    settingsForm,
    settingsFormResetKey,
    submitSettings,
    isSavingSettings,
    hasPendingSettingsResult,
    verifyRoomSettingsResult,
    settingsError,
    settingsResultNotice,
    dismissSettingsResultNotice,
    canKick,
    isKickHost,
    kickLockedReason,
    kickModalOpen,
    openKickModal,
    closeKickModal,
    kickTargets,
    kickPendingTarget,
    kickStatus,
    kickErrorCode,
    isKicking,
    canLookupKickResult,
    isAwaitingKickResolution,
    requestKickConfirm,
    lookupKickResult,
    canOpenFriendInvite,
    friendInviteModalOpen,
    openFriendInviteModal,
    closeFriendInviteModal,
    inviteFriends,
    invitingIds,
    inviteFriend,
    friendInviteError,
    roomSettings: settings,
    roomSettingsVersion: settingsVersion,
    roomAccessType: accessType,
  }
}
