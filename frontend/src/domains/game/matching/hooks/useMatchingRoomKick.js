// 대기방 강퇴: 대상 목록·강퇴 창 열고 닫기·누르면 바로 강퇴
// useMatchingPage가 씀, 요청 보내기·결과 확인은 인게임과 같이 쓰는 useKickPlayerRequest에 맡김
import { useCallback, useMemo, useState } from "react"
import { useMatchingStore, selectRoomMembershipId } from "../store/matchingStore.js"
import { useAuthStore } from "../../../auth/store/auth.store.js"
import { getSocket } from "../../../../shared/socket/socketClient.js"
import { askRoomCb } from "../socket/room.js"
import { KICK_LOCKED_REASONS } from "../constants/roomMessages.js"
import { captureVerificationGuard } from "../../ingame/hooks/kick/guards.js"
import { KICK_REQUEST_STATUS, useKickPlayerRequest } from "../../ingame/hooks/useKickPlayerRequest.js"

// 대기방 강퇴 상태·동작 (roomSyncStatus = 방 확인 상태, 잠긴 까닭 글 고르기용)
export function useMatchingRoomKick({ isRoomVerified = false, roomSyncStatus = "checking" } = {}) {
  const [modalOpen, setModalOpen] = useState(false)

  const myUuid = useAuthStore((s) => s.user?.uuid ?? null)
  const isInRoom = useMatchingStore((s) => s.isInRoom)
  const players = useMatchingStore((s) => s.players)
  const hostUuid = useMatchingStore((s) => s.hostUuid)

  // 방장이고 방 확인이 끝났을 때만 강퇴 가능
  const isHost = Boolean(isInRoom && myUuid && myUuid === hostUuid)
  const canKick = Boolean(isHost && isRoomVerified)
  // 방장인데 잠겼을 때만 까닭 글 (모르는 상태 값이면 "확인하는 중" 글)
  const kickLockedReason = isHost && !canKick
    ? (KICK_LOCKED_REASONS[roomSyncStatus] ?? KICK_LOCKED_REASONS.checking)
    : null

  // 지금 소속 묶음 id (서버 부팅·방·방 인스턴스·내 소속), 바뀌면 진행 중 강퇴는 무효
  const getMembershipScopeId = useCallback(() => {
    const state = useMatchingStore.getState()
    if (!state.isInRoom || !state.roomId) return null
    const authUuid = useAuthStore.getState().user?.uuid ?? null
    const myMembershipId = authUuid ? selectRoomMembershipId(state, authUuid) : null
    return `${state.bootEpoch ?? ""}:${state.roomId}:${state.roomInstanceId ?? ""}:${myMembershipId ?? ""}`
  }, [])

  // 강퇴 결과가 애매할 때 서버에 지금 방을 물어 같은 방인지 확인하고 방을 새로 넣음
  const verifyMembership = useCallback(() => new Promise((resolve) => {
    const socket = getSocket()
    if (!socket) { resolve(false); return }
    // 결과는 한 번만 넘김
    let settled = false
    const finish = (ok) => { if (!settled) { settled = true; resolve(ok) } }
    const isStillCurrent = captureVerificationGuard({
      socket,
      getMembershipScopeId,
      getRevision: () => useMatchingStore.getState().roomRevision,
    })
    try {
      askRoomCb(socket, (response) => {
        // 그사이 소속이 바뀌었거나 방이 없거나 다른 방이면 실패
        if (!isStillCurrent()) { finish(false); return }
        if (!response || response.ok !== true) { finish(false); return }
        if (response.pending === true || !response.room) { finish(false); return }
        const state = useMatchingStore.getState()
        const room = response.room
        if (room.roomId !== state.roomId) { finish(false); return }
        if (room.roomInstanceId !== state.roomInstanceId) { finish(false); return }
        if (room.bootEpoch !== state.bootEpoch) { finish(false); return }
        useMatchingStore.getState().setRoom(room)
        finish(true)
      })
    } catch {
      finish(false)
    }
  }), [getMembershipScopeId])

  // 강퇴 요청 만들기: 내가 방장이고 대상이 지금도 같은 소속으로 앉아 있을 때만
  const buildRequest = useCallback(({ target, requestId }) => {
    const state = useMatchingStore.getState()
    const authUuid = useAuthStore.getState().user?.uuid ?? null
    // 내가 방에 있는 방장이고 방 식별값이 다 있어야 함
    if (!authUuid || !state.isInRoom) return null
    if (state.hostUuid !== authUuid) return null
    if (typeof state.roomId !== "string" || !state.roomId) return null
    if (typeof state.roomInstanceId !== "string" || !state.roomInstanceId) return null
    if (typeof state.bootEpoch !== "string" || !state.bootEpoch) return null
    // 나·대상 소속 id가 지금 앉은 그대로여야 함, 나 자신은 못 내보냄
    const requesterMembershipId = selectRoomMembershipId(state, authUuid)
    if (!requesterMembershipId) return null
    const targetMembershipId = selectRoomMembershipId(state, target.uuid)
    if (!targetMembershipId || targetMembershipId !== target.membershipId) return null
    if (target.uuid === authUuid) return null
    return {
      requestId,
      bootEpoch: state.bootEpoch,
      roomId: state.roomId,
      roomInstanceId: state.roomInstanceId,
      requesterMembershipId,
      targetUuid: target.uuid,
      targetMembershipId,
    }
  }, [])

  // 보내기·결과 확인은 강퇴 요청 훅에 맡김
  const kick = useKickPlayerRequest({ buildRequest, getMembershipScopeId, verifyMembership })
  const { reset: resetKick, status: kickStatus } = kick

  // 강퇴 대상: 나를 뺀, 소속 id가 있는 사람
  const targets = useMemo(() => (players ?? [])
    .filter((player) => player?.uuid && player.uuid !== myUuid)
    .filter((player) => typeof player.membershipId === "string" && player.membershipId.length > 0)
    .map((player) => ({
      uuid: player.uuid,
      nickname: player.nickname,
      membershipId: player.membershipId,
      accountProfilePhotoId: player.accountProfilePhotoId ?? null,
      accountProfileBorderId: player.accountProfileBorderId ?? null,
    })), [players, myUuid])

  // 강퇴 가능할 때만 창 엶 (지난 성공 표시는 지우고 엶)
  const openKickModal = useCallback(() => {
    if (!canKick) return
    if (kickStatus === KICK_REQUEST_STATUS.SUCCEEDED) resetKick()
    setModalOpen(true)
  }, [canKick, kickStatus, resetKick])

  // 닫으면 진행 상태도 지움
  const closeKickModal = useCallback(() => {
    setModalOpen(false)
    resetKick()
  }, [resetKick])

  // 강퇴 성공이면 창을 닫음 (목록에서 그 줄이 빠지는 것 말고는 된 줄 몰라서)
  if (modalOpen && kickStatus === KICK_REQUEST_STATUS.SUCCEEDED) setModalOpen(false)

  // 강퇴 자격 잃으면 창을 닫음 (되찾아도 저절로 다시 안 열리게)
  // 강퇴 보내는 중·결과 확인 중이면 그대로 둠 (방 다시 확인하는 잠깐 사이에 결과 창이 사라지지 않게)
  const kickInProgress = Boolean(kick.isSending || kick.isAwaitingResolution)
  if (modalOpen && !canKick && !kickInProgress) setModalOpen(false)
  // 창 열림 값도 보내는 중·결과 확인 중엔 자격을 안 봄 (자격까지 보면 방 확인이 한 번 끊기는 순간 창이 사라짐)
  const effectiveOpen = modalOpen && (canKick || kickInProgress) && kickStatus !== KICK_REQUEST_STATUS.SUCCEEDED

  return {
    canKick,
    isKickHost: isHost,
    kickLockedReason,
    kickModalOpen: effectiveOpen,
    openKickModal,
    closeKickModal,
    kickTargets: targets,
    kickPendingTarget: kick.pendingTarget,
    kickStatus,
    kickErrorCode: kick.errorCode,
    isKicking: kick.isSending,
    canLookupKickResult: kick.canLookupResult,
    isAwaitingKickResolution: kick.isAwaitingResolution,
    // 줄 "추방" 누름 = 바로 강퇴 (이름은 대기방 페이지가 읽는 옛 이름 그대로)
    requestKickConfirm: kick.kickPlayer,
    lookupKickResult: kick.lookupResult,
  }
}
