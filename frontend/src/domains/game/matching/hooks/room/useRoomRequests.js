// 대기방 요청: 게임 시작·준비 바꾸기·방 삭제
// hooks/room/useRoom이 씀, 방 확인이 끝나야 보내고 응답이 옛것이면 버림
import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { getSocket } from '@/shared/socket/socketClient.js'
import { useMatchingStore } from '../../store/matchingStore'
import { useAuthStore } from '@/domains/auth/store/auth.store'
import { dispatchSfxEvent } from '@/shared/hooks/useSfxRuntime.js'
import { ROOM_SETTINGS_ERROR_CODES } from '@/domains/game/shared/constants/gameSetupSocket.js'
import { GAME_START_MESSAGES } from '../../constants/gameStartMessages.js'
import { ROOM_MESSAGES } from '../../constants/roomMessages.js'
import { READY_EVENT, classifyReady } from '../../utils/roomVersion.js'
import { roomSfx } from '../../utils/roomSfx.js'
import { canSend } from '../../utils/request.js'
import { sendDeleteRoom, sendReady, sendStart } from '../../socket/room.js'
import { appConfirm } from '@/shared/utils/appConfirm.js'
import { traceMatchingFlow } from '../../debug/matchingFlowTrace.js'
import { useInGameStore } from '../../../ingame/store/ingameStore.js'

// 응답이 옛것인지 보는 검사 만들기: 보낼 때 잡은 버전·소속·소켓·방·계정이 하나라도 바뀌면 옛것
const staleCheck = (ctx, verRef, { ver, socket, roomId, uuid, member }) => () => {
  if (!ctx.mountedRef.current) return true
  if (ver !== verRef.current) return true
  if (member !== ctx.memberGenRef.current) return true
  if (socket !== getSocket()) return true
  if (!socket.connected) return true
  if (!window.navigator.onLine) return true
  const current = useMatchingStore.getState()
  if (!current.isInRoom || current.roomId !== roomId) return true
  if (useAuthStore.getState().user?.uuid !== uuid) return true
  return false
}

// 시작·준비·방 삭제 요청 함수 묶음
export function useRoomRequests(ctx, { onRoomDeleted } = {}) {
  const {
    syncStatus, startingRef, readyingRef, deletingRef, selfDeletedRef,
    startVerRef, readyVerRef, memberGenRef, readyAggRef,
    setIsStarting, setIsSettingReady, setStartBlocked, resync, bump, clearStart, clearReady,
  } = ctx

  const [isDeleting, setIsDeleting] = useState(false)

  // 방 삭제: 연결 없으면 알리고, 한 번 확인받은 뒤 보냄 (모두 나가게 되니까, FE-033)
  // 본체는 그릴 때마다 새로 만들고, 밖에 주는 deleteRoom 은 늘 같은 함수 (아래)
  const deleteRoomNow = async () => {
    if (deletingRef.current) return
    const socket = getSocket()
    if (!canSend(socket)) {
      alert(GAME_START_MESSAGES.SOCKET_UNAVAILABLE)
      return
    }
    if (!(await appConfirm(ROOM_MESSAGES.DELETE_CONFIRM))) return
    useMatchingStore.getState().suppressRoomRecover()
    deletingRef.current = true
    selfDeletedRef.current = false
    setIsDeleting(true)
    try {
      const response = await sendDeleteRoom(socket)
      if (response?.ok === false && ctx.mountedRef.current) {
        alert(response.message ?? ROOM_MESSAGES.DELETE_FAILED)
        return
      }
      if (response?.ok !== false) {
        selfDeletedRef.current = true
        queueMicrotask(() => {
          if (!ctx.mountedRef.current) return
          if (!useMatchingStore.getState().isInRoom && window.location.pathname !== "/game-matching") return
          if (useMatchingStore.getState().isInRoom) {
            ctx.applyVerified(() => useMatchingStore.getState().clearRoom())
          }
          onRoomDeleted?.({ reason: "room_deleted_event", silent: true })
        })
      }
    } catch {
      if (ctx.mountedRef.current) alert(ROOM_MESSAGES.DELETE_FAILED)
    } finally {
      deletingRef.current = false
      if (ctx.mountedRef.current) setIsDeleting(false)
    }
  }

  // 밖에 주는 방 삭제는 늘 같은 함수, 부르면 마지막으로 그린 본체를 부름
  // 그릴 때마다 바뀌면 handleBack 도 바뀌어 모바일 틀 «뒤로» 등록이 끝없이 다시 그림 (Maximum update depth, 2026-12-17)
  const deleteRoomNowRef = useRef(deleteRoomNow)
  useLayoutEffect(() => {
    deleteRoomNowRef.current = deleteRoomNow
  })
  const deleteRoom = useCallback(() => deleteRoomNowRef.current(), [])

  // 게임 시작: 막히면 안내 창 띄움
  const startGame = async () => {
    // 연타·연결 없음·방 확인 전이면 안 보냄
    if (startingRef.current) return
    const socket = getSocket()
    if (!canSend(socket)) {
      setStartBlocked(GAME_START_MESSAGES.SOCKET_UNAVAILABLE)
      return
    }
    if (syncStatus !== 'verified') {
      setStartBlocked(GAME_START_MESSAGES.ROOM_SYNC_PENDING)
      return
    }

    // 보낼 때 값 잡아 둠, 설정 버전 모르면 안 보냄
    startVerRef.current += 1
    const ver = startVerRef.current
    const { roomId, settingsVersion } = useMatchingStore.getState()
    const uuid = useAuthStore.getState().user?.uuid
    const member = memberGenRef.current
    if (!roomId || !Number.isSafeInteger(settingsVersion)) {
      setStartBlocked(GAME_START_MESSAGES.ROOM_SYNC_PENDING)
      return
    }
    const isStale = staleCheck(ctx, startVerRef, { ver, socket, roomId, uuid, member })

    startingRef.current = true
    setIsStarting(true)
    traceMatchingFlow("start_game_request", {
      roomId,
      settingsVersion,
      member,
      socketId: socket.id ?? null,
    })
    try {
      const response = await sendStart(socket, {
        roomId,
        expectedSettingsVersion: settingsVersion,
      })
      traceMatchingFlow("start_game_response", {
        ok: response?.ok,
        code: response?.code,
        gameId: response?.gameId,
        stale: isStale(),
        memberGen: memberGenRef.current,
      })
      // 그사이 바뀌었으면 응답 버림 (game_started로 방이 비워진 뒤 ACK는 late_ok로 처리)
      if (isStale()) {
        const activeGameId = useInGameStore.getState().gameId
        if (response?.ok && response?.gameId && activeGameId === response.gameId) {
          traceMatchingFlow("start_game_response_late_ok", { gameId: activeGameId })
          return
        }
        traceMatchingFlow("start_game_response_dropped", { reason: "stale", activeGameId })
        return
      }

      // 실패: 방 상태가 바뀐 거면 방 다시 확인
      if (!response?.ok) {
        if (response?.code === 'ROOM_STATE_CHANGED') resync()
        setStartBlocked(response?.message ?? GAME_START_MESSAGES.FALLBACK)
      }
    } catch (err) {
      traceMatchingFlow("start_game_response_error", {
        stale: isStale(),
        message: err instanceof Error ? err.message : String(err),
      })
      // 응답 못 받으면 시간 초과 안내
      if (!isStale()) setStartBlocked(GAME_START_MESSAGES.REQUEST_TIMEOUT)
    } finally {
      // 내 요청이 마지막 요청일 때만 시작 중 표시 끔
      if (ver === startVerRef.current && member === memberGenRef.current) {
        clearStart()
      }
    }
  }

  // 준비 바꾸기: 실패는 alert로 알림
  const setReady = async (isReady) => {
    // 연타·연결 없음·방 확인 전이면 안 보냄
    if (readyingRef.current) return
    const socket = getSocket()
    if (!canSend(socket)) {
      alert(GAME_START_MESSAGES.SOCKET_UNAVAILABLE)
      return
    }
    if (syncStatus !== 'verified') {
      alert(ROOM_MESSAGES.CHECKING)
      return
    }

    // 보낼 때 값 잡아 둠 (준비 집계 횟수도 잡아서 응답의 canStart를 믿어도 되는지 봄)
    readyVerRef.current += 1
    const ver = readyVerRef.current
    const { roomId, settingsVersion } = useMatchingStore.getState()
    const uuid = useAuthStore.getState().user?.uuid
    const member = memberGenRef.current
    const readyAgg = readyAggRef.current
    if (!roomId || !Number.isSafeInteger(settingsVersion)) {
      alert(ROOM_MESSAGES.CHECKING)
      return
    }
    const isStale = staleCheck(ctx, readyVerRef, { ver, socket, roomId, uuid, member })

    readyingRef.current = true
    setIsSettingReady(true)
    try {
      const response = await sendReady(socket, {
        isReady,
        roomId,
        expectedSettingsVersion: settingsVersion,
      })
      // 그사이 바뀌었으면 응답 버림
      if (isStale()) return

      if (response?.ok) {
        // 다른 방 응답이거나 옛 응답이면 버림, 더 새 설정이면 방 다시 확인
        const current = useMatchingStore.getState()
        if (response.roomId !== undefined && response.roomId !== current.roomId) return
        const verdict = classifyReady(current, uuid, {
          settingsVersion: response.settingsVersion, readyRevision: response.readyRevision,
        })
        if (verdict === READY_EVENT.STALE) return
        if (verdict === READY_EVENT.NEWER) {
          resync()
          return
        }
        // 그사이 다른 사람 준비가 바뀌었으면 canStart는 안 믿고 방 다시 확인
        const roomWideFresh = readyAggRef.current === readyAgg
        current.setPlayerReady(
          uuid,
          response.isReady,
          roomWideFresh ? response.canStart : undefined,
          response.readyRevision,
        )
        if (roomWideFresh) {
          bump()
        } else {
          resync()
        }
        const sfx = roomSfx('room-ready-changed', response.sfxEvent, useAuthStore.getState())
        if (sfx) dispatchSfxEvent(sfx)
      } else if (response?.code === ROOM_SETTINGS_ERROR_CODES.SETTINGS_VERSION_CONFLICT) {
        // 설정 버전 충돌: 방 다시 확인하고 알림
        resync()
        alert(response.message ?? ROOM_MESSAGES.SETTINGS_CHANGED)
      } else {
        // 그 밖 실패
        alert(response?.message ?? ROOM_MESSAGES.READY_FAILED)
      }
    } catch {
      // 응답 못 받으면 다시 시도 안내
      if (!isStale()) alert(ROOM_MESSAGES.READY_RETRY)
    } finally {
      // 내 요청이 마지막 요청일 때만 준비 중 표시 끔
      if (ver === readyVerRef.current && member === memberGenRef.current) {
        clearReady()
      }
    }
  }

  return { deleteRoom, isDeleting, startGame, setReady }
}
