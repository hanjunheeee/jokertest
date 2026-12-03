// 스냅샷·진행 알림의 공개 득표 수(플레이어 uuid → 받은 표 수)
import { INGAME_DAY_PHASES } from "../dayPhase.js"
import { BAD, isNonEmptyString, isNonNegativeInteger, isPlainObject } from "./checks.js"

function isActiveVoteReceiptPhase(response) {
  const activeDayVote = response.phase === "DAY" && response.dayPhase === INGAME_DAY_PHASES.VOTE
  const activeTribunal = response.phase === "TRIBUNAL"
    && isPlainObject(response.tribunal)
    && response.tribunal.resolved !== true
  return activeDayVote || activeTribunal
}

export function readPublicVoteReceiptCounts(response, roster) {
  if (!isActiveVoteReceiptPhase(response)) return null

  if (!Object.hasOwn(response, "publicVoteReceiptCounts")) return {}

  const raw = response.publicVoteReceiptCounts
  if (raw === null) return {}
  if (!isPlainObject(raw)) return BAD

  const counts = {}
  for (const [uuid, count] of Object.entries(raw)) {
    if (!isNonEmptyString(uuid) || !roster.has(uuid)) return BAD
    if (!isNonNegativeInteger(count) || count === 0) return BAD
    counts[uuid] = count
  }
  return counts
}