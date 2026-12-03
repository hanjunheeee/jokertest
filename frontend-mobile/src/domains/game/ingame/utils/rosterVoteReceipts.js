// 플레이어 목록에 보여줄 공개 득표 수
import { INGAME_DAY_PHASES } from "@/domains/game/ingame/utils/dayPhase.js"

export function shouldShowRosterVoteReceipts(state) {
    if (!state) return false
    return state.phase === "DAY" && state.dayPhase === INGAME_DAY_PHASES.VOTE
}

export function rosterVoteReceiptCount(state, playerId) {
    if (!shouldShowRosterVoteReceipts(state)) return 0
    const counts = state.publicVoteReceiptCounts
    if (!counts || typeof counts !== "object") return 0
    const count = counts[playerId]
    return Number.isInteger(count) && count > 0 ? count : 0
}