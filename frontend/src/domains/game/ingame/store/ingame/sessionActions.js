// 판 정보 액션 묶음: 판 시작 정보·참여 바뀜·본인 진행·종료 결과 무효화·오류·비우기
// 입구 파일이 create 할 때 펼쳐 씀
import {
  CLEARED_DAWN_REPORT,
  CLEARED_NIGHT_PRIVATE_RESULT,
  SELF_SUBMISSION_KEYS,
} from "../../constants/store/ingameStore.js"
import { isPublicProgress, normalizeGameState, pickHostUuid } from "../../utils/store/gamePayload.js"
import { tagDayVoteSubmissionDay } from "../../utils/store/selfActed.js"
import { isConfirmedWin } from "./terminalScope.js"

// 사건 모양 검사용 (배열·null 빼고 객체만)
const isPlainObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value)

export const sessionActions = (set) => ({
  // 판 시작 정보 넣기, 매칭 방의 판 시작 사건이 부름
  // 다른 판으로 바뀌면 밤 개인 결과·낮 시작 연출을 비움
  setGamePayload: ({ gameId, state, hostUuid }) =>
    set((current) => {
      const nextGameId = gameId ?? state?.id ?? null
      return {
        gameId: nextGameId,
        state: normalizeGameState(state),
        hostUuid: pickHostUuid(state, hostUuid),
        error: null,
        ...(nextGameId !== current.gameId
          ? { ...CLEARED_NIGHT_PRIVATE_RESULT, ...CLEARED_DAWN_REPORT }
          : {}),
      }
    }),

  // 참여 여부 바뀜 반영 (더 새 버전이고, 지금 명단과 정확히 같은 사람들일 때만)
  applyParticipationChanged: (payload) =>
    set((current) => {
      // 모양·지금 판·더 새 참여 버전인지, 명단이 비어 오면 거절
      if (!isPlainObject(payload)) return current
      if (typeof payload.gameId !== "string" || payload.gameId.length === 0) return current
      if (!current.gameId || !current.state) return current
      if (payload.gameId !== current.gameId) return current
      if (!Number.isInteger(payload.participationRevision) || payload.participationRevision < 0) return current
      if (payload.participationRevision <= (current.state.participationRevision ?? 0)) return current
      if (!Array.isArray(payload.players) || payload.players.length === 0) return current

      // 항목 모양 검사, 같은 사람 두 번이면 거절
      const byUuid = new Map()
      for (const entry of payload.players) {
        if (!isPlainObject(entry)) return current
        if (typeof entry.uuid !== "string" || entry.uuid.length === 0) return current
        if (typeof entry.isParticipating !== "boolean") return current
        if (byUuid.has(entry.uuid)) return current
        byUuid.set(entry.uuid, entry.isParticipating)
      }
      // 지금 명단과 사람 수·얼굴이 같아야 함
      const roster = new Set((current.state.players ?? []).map((p) => p.uuid))
      if (byUuid.size !== roster.size) return current
      for (const uuid of byUuid.keys()) {
        if (!roster.has(uuid)) return current
      }

      // 방장이 같이 오면 바꾸고, 아니면 그대로
      const nextHostUuid = typeof payload.hostUuid === "string" && payload.hostUuid.length > 0
        ? payload.hostUuid
        : current.hostUuid

      return {
        hostUuid: nextHostUuid,
        state: {
          ...current.state,
          hostUuid: nextHostUuid,
          participationRevision: payload.participationRevision,
          players: (current.state.players ?? []).map((p) => ({
            ...p,
            isParticipating: byUuid.get(p.uuid),
          })),
          ...(isPublicProgress(payload.progress)
            ? { progress: { ...payload.progress } }
            : {}),
        },
      }
    }),

  // 다른 사람 끊김·다시 붙음 반영 (서버 session_player_connection_changed, 스냅샷 isConnected와 같은 뜻)
  applyPlayerConnectionChanged: (payload) =>
    set((current) => {
      if (!isPlainObject(payload)) return current
      if (!current.gameId || !current.state) return current
      if (payload.gameId !== current.gameId) return current
      if (typeof payload.uuid !== "string" || payload.uuid.length === 0) return current
      if (typeof payload.isConnected !== "boolean") return current
      const players = Array.isArray(current.state.players) ? current.state.players : []
      const index = players.findIndex((player) => player?.uuid === payload.uuid)
      if (index < 0 || players[index].isConnected === payload.isConnected) return current
      const nextPlayers = players.map((player, i) => (i === index ? { ...player, isConnected: payload.isConnected } : player))
      return { state: { ...current.state, players: nextPlayers } }
    }),

  // 본인 제출 상태 반영 (참여 버전이 뒤처지지 않고, 진행 순번이 더 새 것일 때만)
  applySelfProgress: (payload) =>
    set((current) => {
      // 모양·지금 판·참여 버전이 뒤처지지 않는지
      if (!isPlainObject(payload)) return current
      if (typeof payload.gameId !== "string" || payload.gameId.length === 0) return current
      if (!current.gameId || !current.state) return current
      if (payload.gameId !== current.gameId) return current
      if (!Number.isInteger(payload.participationRevision) || payload.participationRevision < 0) return current
      if (payload.participationRevision < (current.state.participationRevision ?? 0)) return current
      if (!isPlainObject(payload.self)) return current

      // 순번이 오면 더 커야 하고, 안 오면 아직 순번을 받은 적 없을 때만
      const appliedSeq = current.state.selfProgressSeq ?? 0
      const incomingSeq = payload.selfProgressSeq
      if (Number.isInteger(incomingSeq)) {
        if (incomingSeq <= appliedSeq) return current
      } else if (appliedSeq > 0) {
        return current
      }

      // 제출 상태 키만 골라 덮음
      const nextSelf = { ...current.state.self }
      for (const key of SELF_SUBMISSION_KEYS) {
        if (Object.hasOwn(payload.self, key)) nextSelf[key] = payload.self[key]
      }

      // 낮 표 기록엔 받은 날짜를 붙임 (다음 날 같은 회차 1과 안 헷갈리게)
      const submissionDay = Number.isInteger(payload.dayIndex) ? payload.dayIndex : current.state.dayIndex
      const taggedSelf = Object.hasOwn(payload.self, "hasSubmittedDayVote")
        ? tagDayVoteSubmissionDay(nextSelf, submissionDay)
        : nextSelf

      const payloadDayIndex = Number.isInteger(payload.dayIndex) ? payload.dayIndex : null
      const staleVoteReceipts = payloadDayIndex !== null && payloadDayIndex !== current.state.dayIndex
      let voteReceiptPatch = {}
      if (staleVoteReceipts) {
        voteReceiptPatch = { publicVoteReceiptCounts: null }
      } else if (
        Object.hasOwn(payload, "publicVoteReceiptCounts")
        && isPlainObject(payload.publicVoteReceiptCounts)
      ) {
        voteReceiptPatch = { publicVoteReceiptCounts: { ...payload.publicVoteReceiptCounts } }
      }

      return {
        state: {
          ...current.state,
          self: taggedSelf,
          ...(Number.isInteger(incomingSeq) ? { selfProgressSeq: incomingSeq } : {}),
          ...(isPublicProgress(payload.progress) ? { progress: { ...payload.progress } } : {}),
          ...voteReceiptPatch,
        },
      }
    }),

  // 지금 범위에서 확정 안 된 승패 결과는 지움 (다시 묶기 실패 때 옛 계정 결과로 이동 막기)
  invalidateUnconfirmedTerminalResult: (currentScope = null) =>
    set((current) => {
      if (!current.gameId || !current.state) return current
      if (current.state.phase !== "ENDED") return current
      if (!current.state.winResult) return current
      if (isConfirmedWin(current.state.winResult, currentScope, current)) return current
      return { state: { ...current.state, winResult: null } }
    }),

  // 오류 넣기 (지금은 시험만 부름)
  setGameError: (error) => set({ error }),

  // 판 정보 전부 비우기
  clearGame: () =>
    set({
      gameId: null, state: null, hostUuid: null, error: null,
      ...CLEARED_NIGHT_PRIVATE_RESULT,
      ...CLEARED_DAWN_REPORT,
    }),
})
