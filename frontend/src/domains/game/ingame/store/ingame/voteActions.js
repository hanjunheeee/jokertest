// 투표 결과 액션 묶음: 낮 투표 판정·재판 판정 반영 (낮 마감 시각 같이 반영)
// 입구 파일이 create 할 때 펼쳐 씀, 판 진행 이벤트 손잡이(낮)가 넘김
import {
  CLEARED_DAWN_REPORT,
  CLEARED_DAY_PHASE_TIMER,
  CLEARED_NIGHT_PRIVATE_RESULT,
  CLEARED_NIGHT_TURN,
} from "../../constants/store/ingameStore.js"
import { getDayVoteRound, parseDayVoteRoundFields } from "../../utils/dayVoteRound.js"
import { applyTribunalResolvedPure } from "../applyTribunalResolved.js"
import { clearSelfActed, clearTribunalVoteSubmission } from "../../utils/store/selfActed.js"
import { commitWithReceipt } from "./receiptScope.js"

// 밤에 들어설 때 개인 결과·지난 낮 시작 연출 지우는 조각 (이미 밤이면 그대로 둠)
function clearOnNightEntry(current) {
  return current.state?.phase === "NIGHT" ? null : { ...CLEARED_NIGHT_PRIVATE_RESULT, ...CLEARED_DAWN_REPORT }
}

// 재판 없이 밤으로 가는 판정 결과 (동표·기권이 최다 득표 이상·전원 기권·피고로 뽑힌 사람이 끊겨 있음)
const NIGHT_OUTCOMES = new Set(["TIE", "ABSTAIN_MAJORITY", "ABSTAINED", "DEFENDANT_DISCONNECTED"])

export const voteActions = (set) => ({
  // 낮 투표 판정 반영: 재판·동표/기권/끊긴 피고(밤으로), 재투표는 삭제돼 안 받음
  applyDayVoteResolvedToPhase: (gameId, dayIndex, resolution = {}) =>
    set((current) => {
      const { outcome, defendantUuid, round = 1 } = resolution
      // 그 판·그 낮·그 번호일 때만
      if (typeof gameId !== "string" || gameId.trim().length === 0) return current
      if (!Number.isInteger(dayIndex)) return current
      if (!current.gameId || !current.state) return current
      if (gameId !== current.gameId) return current
      if (current.state.phase !== "DAY") return current
      if (dayIndex !== current.state.dayIndex) return current
      if (round !== getDayVoteRound(current.state)) return current
      const roundFields = parseDayVoteRoundFields(resolution)
      if (!roundFields) return current
      const dayVoteResolution = {
        outcome,
        tribunalTargetUuid: outcome === "TRIBUNAL" ? defendantUuid : null,
        ...roundFields,
        publicVoteCount: resolution.publicVoteCount,
        publicAbstainCount: resolution.publicAbstainCount,
      }

      // 재판: 피고가 있어야 함, 낮을 벗어나 낮 마감 시각 비움
      // 지난 재판 표 냈음 표시도 지움 (안 지우면 둘째 날 재판에서 단추 대신 "투표 완료"가 뜸)
      if (outcome === "TRIBUNAL") {
        if (typeof defendantUuid !== "string" || defendantUuid.length === 0) return current
        const stateWithoutTribunalVote = { ...current.state, ...clearTribunalVoteSubmission(current.state) }
        return {
          state: {
            ...stateWithoutTribunalVote,
            phase: "TRIBUNAL",
            dayPhase: null,
            dayVoteResolution,
            publicVoteReceiptCounts: null,
            tribunal: { defendantUuid },
            // 재판 마감 시각 (판정에 실려 왔을 때만, 아니면 옛 값 지움)
            tribunalDeadline: Number.isFinite(resolution.tribunalDeadline) && resolution.tribunalDeadline > 0
              ? resolution.tribunalDeadline
              : null,
            ...CLEARED_DAY_PHASE_TIMER,
            ...clearSelfActed(stateWithoutTribunalVote),
          },
        }
      }
      // 동표·기권·끊긴 피고: 바로 밤으로, 낮 마감 시각·밤 개인 결과·지난 낮 시작 연출 비움
      // 받아 둔 밤 차례는 안 지움 (밤 첫 차례 방송이 이 판정보다 먼저 올 수 있음, 낮 시작 때 이미 비워서 옛 차례는 없음)
      if (NIGHT_OUTCOMES.has(outcome)) {
        return {
          state: {
            ...current.state,
            phase: "NIGHT",
            dayPhase: null,
            dayVoteResolution,
            publicVoteReceiptCounts: null,
            ...CLEARED_DAY_PHASE_TIMER,
            ...(current.state.nightTurnRole ? {} : CLEARED_NIGHT_TURN),
            ...clearSelfActed(current.state),
          },
          ...CLEARED_NIGHT_PRIVATE_RESULT,
          ...CLEARED_DAWN_REPORT,
        }
      }
      return current
    }),

  // 재판 판정 반영 (계산은 applyTribunalResolvedPure, 밤으로 가면 밤 정리 조각을 더함)
  applyTribunalResolved: (payload, receipt = null) =>
    commitWithReceipt(receipt, set, (current) => {
      const patch = applyTribunalResolvedPure(current, payload)
      if (patch === current) return current
      if (patch.state?.phase !== "NIGHT") return patch
      return {
        ...patch,
        state: { ...patch.state, ...clearSelfActed(patch.state) },
        ...clearOnNightEntry(current),
      }
    }),
})
