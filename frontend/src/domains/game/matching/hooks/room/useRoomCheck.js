// 서버에 지금 내 방을 물어서 대기방 상태가 맞는지 확인 (확인돼야 시작·준비·설정 가능)
// hooks/room/useRoom이 씀, 소켓이 붙거나 다시 연결되면 확인 시작
// 확인 도중 다른 반영이 끼거나 소켓·계정·방이 바뀌면 그 응답은 버림
// 200줄 넘지만 한 파일에 둠: 묶음 id·요청 버전·재시도 타이머를 효과 하나 안의 지역 변수로 함수들이 같이 써서, 나누면 정리 시점이 어긋남
import { useEffect } from 'react'
import { getSocket } from '@/shared/socket/socketClient.js'
import { useMatchingStore } from '../../store/matchingStore'
import { useAuthStore } from '@/domains/auth/store/auth.store'
import { dispatchUiSfx } from '@/shared/hooks/useSfxRuntime.js'
import { appConfirm } from '@/shared/utils/appConfirm.js'
import {
  EMPTY_ROOM_MAX_RETRIES,
  EMPTY_ROOM_RETRY_MS,
  FAILED_RECHECK_MS,
  MATCHING_DISCONNECT_EXIT_MS,
  PENDING_MAX_RETRIES,
  PENDING_RETRY_MS,
} from '../../constants/roomTiming.js'
import { ROOM_MESSAGES } from '../../constants/roomMessages.js'
import { onConnection } from '../../socket/events.js'
import { askRoom } from '../../socket/room.js'
import { traceMatchingFlow } from '../../debug/matchingFlowTrace.js'
import { acceptRoomCheckKickNotice } from '../../utils/kickNotice.js'

// 방 확인 효과 (소켓·방 삭제 콜백 바뀌면 다시 붙음)
export function useRoomCheck(ctx, socket, onRoomDeleted) {
  useEffect(() => {
    const {
      setSyncStatus, identityRef, applyGenRef, memberGenRef,
      bumpRef, resyncRef, invalidateRef, applyVerified, dropRequests,
    } = ctx
    // 소켓 없으면 연결 기다림 표시만
    if (!socket) {
      setSyncStatus('waiting_socket')
      return
    }

    // 새 소켓이면 그 소켓·계정을 기억, 계정이 바뀌면 확인 안 함
    if (identityRef.current.socket !== socket) {
      identityRef.current = { socket, uuid: useAuthStore.getState().user?.uuid ?? null }
    }
    const isSameIdentity = () =>
      identityRef.current.uuid === (useAuthStore.getState().user?.uuid ?? null)

    // 확인 묶음(series) 상태: 묶음 id·요청 버전이 바뀌면 옛 응답 버림
    let cancelled = false
    let serverConfirmedRoom = false
    let retryTimer = null
    let disconnectExitTimer = null
    let seriesId = 0
    let reqVer = 0
    let inFlight = false

    // 방 반영 세대 올림 (확인 결과 넣은 뒤 그 전 응답 버리게)
    const advance = () => { applyGenRef.current += 1 }
    // 다시 확인할지 묻는 창은 한 번만 (확인 성공·재연결 때 다시 풂)
    let prompted = false
    // 서버가 끊긴 동안 추방됐다고 알려 줌 (낡은 답의 안내는 안 받음 → 서버가 지우지 않아 다음 확인에 또 옴)
    let kickedWhileAway = false

    // 진행 중 확인 무효화, 재시도 타이머 지움
    const stopCheck = () => {
      seriesId += 1
      reqVer += 1
      inFlight = false
      if (retryTimer !== null) {
        window.clearTimeout(retryTimer)
        retryTimer = null
      }
    }

    // 실패 뒤 조용히 다시 확인 걸기 (취소해도 계속 막혀 있지 않게)
    const scheduleRecheck = () => {
      if (retryTimer !== null) return
      retryTimer = window.setTimeout(() => {
        retryTimer = null
        if (!cancelled) startSeries({ resetPrompt: false })
      }, FAILED_RECHECK_MS)
    }

    // 확인 실패: 한 번만 다시 확인할지 물음, 취소했거나 이미 물었으면 잠시 뒤 다시 확인
    const fail = async (id) => {
      if (cancelled || id !== seriesId) return
      setSyncStatus('failed')
      if (prompted) {
        scheduleRecheck()
        return
      }
      prompted = true
      const confirmed = Boolean(await appConfirm(ROOM_MESSAGES.CHECK_RETRY))
      if (cancelled || id !== seriesId) return
      dispatchUiSfx(confirmed ? 'ui-confirm' : 'ui-cancel')
      if (confirmed) {
        startSeries({ resetPrompt: false })
      } else {
        scheduleRecheck()
      }
    }

    // 확인 한 번 보내기
    const attempt = (id, retryCount, emptyRetryCount = 0) => {
      if (cancelled || id !== seriesId) return

      const activeSocket = getSocket()
      if (!activeSocket?.connected || !window.navigator.onLine) {
        setSyncStatus('waiting_socket')
        return
      }
      if (!isSameIdentity()) {
        setSyncStatus('waiting_socket')
        return
      }
      identityRef.current.socket = activeSocket

      // 보낼 때 값 잡아 둠, 응답 올 때 하나라도 바뀌었으면 버림
      reqVer += 1
      const ver = reqVer
      const reqSocket = activeSocket
      const matching = useMatchingStore.getState()
      const reqRoomId = matching.roomId
      const clientInRoom = matching.isInRoom === true
      const reqUuid = useAuthStore.getState().user?.uuid
      const reqApplyGen = applyGenRef.current
      const reqMember = memberGenRef.current

      const isStale = () =>
        cancelled ||
        reqSocket !== getSocket() ||
        id !== seriesId ||
        ver !== reqVer ||
        useAuthStore.getState().user?.uuid !== reqUuid ||
        applyGenRef.current !== reqApplyGen ||
        memberGenRef.current !== reqMember

      // 방 id는 만들기 직후 세대가 바뀔 수 있음 — 응답 방 id가 지금 스토어와 같으면 살림
      const isRoomMismatch = () => {
        const currentRoomId = useMatchingStore.getState().roomId
        if (reqRoomId === currentRoomId) return false
        if (reqRoomId == null || currentRoomId == null) {
          return useMatchingStore.getState().roomLocalTrustUntil <= Date.now()
        }
        return true
      }

      inFlight = true
      askRoom(reqSocket, { kickNotice: true })
        .then((response) => {
          // 마지막으로 보낸 확인의 응답일 때만 진행 중 표시 끔
          if (ver === reqVer) inFlight = false
          if (isStale() || isRoomMismatch()) {
            const responseRoomId = response?.room?.roomId ?? response?.room?.id ?? null
            const storeRoomId = useMatchingStore.getState().roomId
            if (
              response?.ok && response.room
              && responseRoomId != null
              && (responseRoomId === storeRoomId || useMatchingStore.getState().roomLocalTrustUntil > Date.now())
            ) {
              traceMatchingFlow("room_check_apply_despite_mismatch", { reqRoomId, storeRoomId, responseRoomId })
            } else {
              if (isStale()) traceMatchingFlow("room_check_stale_drop", { reqRoomId, ver })
              return
            }
          }

          // 서버가 거절하면 실패
          if (!response?.ok) {
            fail(id)
            return
          }

          // 끊긴 동안 추방됨: 방 목록 안내 글로 남기고 서버에 받았다고 알림 (낡은 답은 위에서 버림)
          if (acceptRoomCheckKickNotice(response, useAuthStore.getState().user?.uuid === reqUuid, reqSocket)) kickedWhileAway = true

          // 방 있음: 확인된 방으로 넣음 (목록에 내 자리 없으면 방 없음과 같이 처리)
          if (response.room) {
            const seatedUuid = useAuthStore.getState().user?.uuid ?? null
            const listed = Array.isArray(response.room.players) ? response.room.players : []
            if (seatedUuid && !listed.some((player) => player?.uuid === seatedUuid)) {
              traceMatchingFlow("room_check_not_seated", {
                reqRoomId,
                responseRoomId: response.room.roomId ?? response.room.id ?? null,
              })
              applyVerified(() => useMatchingStore.getState().clearRoom())
              advance()
              onRoomDeleted?.({
                reason: "room_check_empty",
                trustUntil: useMatchingStore.getState().roomLocalTrustUntil,
                reqRoomId,
                serverConfirmedRoom,
              })
              return
            }
            serverConfirmedRoom = true
            kickedWhileAway = false
            traceMatchingFlow("room_check_verified", { roomId: response.room.roomId ?? response.room.id })
            applyVerified(() => {
              useMatchingStore.getState().setRoom(response.room)
              useMatchingStore.getState().clearLocalRoomTrust()
            })
            advance()
            setSyncStatus('verified')
            prompted = false
            return
          }

          // 서버가 아직 방을 만드는 중: 정해진 횟수만 다시 물음
          if (response.pending) {
            if (retryCount < PENDING_MAX_RETRIES) {
              retryTimer = window.setTimeout(() => {
                retryTimer = null
                attempt(id, retryCount + 1, emptyRetryCount)
              }, PENDING_RETRY_MS)
              return
            }
            fail(id)
            return
          }

          // 클라에는 방이 있는데 서버만 아직 없음: 바로 목록으로 보내지 않고 잠깐 재확인
          // (끊긴 동안 추방됐으면 서버가 뺐다고 확정 → 재확인·아래 미룸 없이 바로 비우고 room_kicked로 나감, 알림 창 대신 추방 안내 창)
          if (!kickedWhileAway && (reqRoomId || clientInRoom) && emptyRetryCount < EMPTY_ROOM_MAX_RETRIES) {
            retryTimer = window.setTimeout(() => {
              retryTimer = null
              attempt(id, retryCount, emptyRetryCount + 1)
            }, EMPTY_ROOM_RETRY_MS)
            return
          }

          // 방 없음: 방 비우고 나감 (아래 두 경우는 잠시 뒤 다시 확인)
          // 시작 직후: 서버 방은 없어졌는데 game_started가 뒤따를 수 있음 (방을 먼저 비우면 안 됨)
          if (!kickedWhileAway && ctx.startingRef.current) {
            traceMatchingFlow("room_check_defer_clear", { reason: "starting_ref", reqRoomId })
            scheduleRecheck()
            return
          }
          if (!kickedWhileAway && useMatchingStore.getState().roomLocalTrustUntil > Date.now()) {
            const trustUntil = useMatchingStore.getState().roomLocalTrustUntil
            traceMatchingFlow("room_check_defer_clear", { reason: "local_trust", reqRoomId, trustUntil })
            scheduleRecheck()
            return
          }
          const trustUntil = useMatchingStore.getState().roomLocalTrustUntil
          const hadRoom = Boolean(reqRoomId) && clientInRoom
          traceMatchingFlow("room_check_empty", {
            reqRoomId, clientInRoom, emptyRetryCount, serverConfirmedRoom, trustUntil, hadRoom,
          })
          applyVerified(() => useMatchingStore.getState().clearRoom())
          advance()
          if (hadRoom || kickedWhileAway) {
            onRoomDeleted?.({ reason: kickedWhileAway ? "room_kicked" : "room_check_empty", trustUntil, reqRoomId, serverConfirmedRoom })
          }
        })
        .catch(() => {
          // 응답 못 받으면(시간 초과 등) 실패
          if (ver === reqVer) inFlight = false
          if (!isStale()) fail(id)
        })
    }

    // 새 확인 묶음 시작
    const startSeries = ({ resetPrompt }) => {
      if (retryTimer !== null) {
        window.clearTimeout(retryTimer)
        retryTimer = null
      }
      seriesId += 1
      if (resetPrompt) prompted = false
      setSyncStatus('checking')
      attempt(seriesId, 0)
    }

    // 다른 훅이 부르는 입구: 반영 세대 올림 / 방 다시 확인 / 확인 무효화
    bumpRef.current = () => {
      applyGenRef.current += 1
      if (!cancelled && inFlight) startSeries({ resetPrompt: false })
    }
    resyncRef.current = () => {
      if (cancelled) return
      applyGenRef.current += 1
      startSeries({ resetPrompt: false })
    }
    invalidateRef.current = () => {
      if (cancelled) return
      applyGenRef.current += 1
      startSeries({ resetPrompt: false })
    }

    // 이미 연결돼 있으면 바로 확인, 아니면 연결 기다림
    if (socket.connected) {
      startSeries({ resetPrompt: true })
    } else {
      setSyncStatus('waiting_socket')
    }

    // 다시 연결되면 확인, 끊기면 보낸 요청 무효화
    const clearDisconnectExitTimer = () => {
      if (disconnectExitTimer !== null) {
        window.clearTimeout(disconnectExitTimer)
        disconnectExitTimer = null
      }
    }

    const scheduleDisconnectExit = () => {
      clearDisconnectExitTimer()
      if (!useMatchingStore.getState().isInRoom) return
      disconnectExitTimer = window.setTimeout(() => {
        disconnectExitTimer = null
        if (cancelled) return
        const active = getSocket()
        if (active?.connected) return
        if (!useMatchingStore.getState().isInRoom) return
        traceMatchingFlow("room_check_disconnect_exit", { reason: "socket_stale" })
        applyVerified(() => useMatchingStore.getState().clearRoom())
        onRoomDeleted?.({ reason: "socket_stale" })
      }, MATCHING_DISCONNECT_EXIT_MS)
    }

    const handleConnect = () => {
      clearDisconnectExitTimer()
      startSeries({ resetPrompt: true })
    }
    const handleDisconnect = () => {
      stopCheck()
      dropRequests()
      setSyncStatus('waiting_socket')
      scheduleDisconnectExit()
    }
    // 브라우저가 오프라인 되면 끊긴 것과 같게 처리
    const handleOffline = () => {
      stopCheck()
      dropRequests()
      setSyncStatus('waiting_socket')
      scheduleDisconnectExit()
    }
    // 온라인 돌아오면 지금 소켓이 붙어 있을 때만 다시 확인
    const handleOnline = () => {
      if (cancelled) return
      if (socket !== getSocket()) return
      if (socket.connected) startSeries({ resetPrompt: true })
    }
    const off = onConnection(socket, { connect: handleConnect, disconnect: handleDisconnect })
    window.addEventListener('offline', handleOffline)
    window.addEventListener('online', handleOnline)

    // 떠날 때 입구 함수 지우고 진행 중 확인·요청 무효화
    return () => {
      cancelled = true
      bumpRef.current = null
      resyncRef.current = null
      invalidateRef.current = null
      stopCheck()
      dropRequests()
      clearDisconnectExitTimer()
      off()
      window.removeEventListener('offline', handleOffline)
      window.removeEventListener('online', handleOnline)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [socket, onRoomDeleted])
}
