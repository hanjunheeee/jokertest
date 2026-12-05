// 설정 편집 폼 값 → 방 설정 바꾸기 요청 payload
// matching/hooks/room/useSettingsSave가 씀
import { ROLE_COMPOSITION_MODES } from "../../constants/roleComposition.js"
import { pickRoleCounts } from "../buildCreateRoomPayload.js"
import { collectSpecifiedRoleTimes } from "./nightTimes.js"
import { pickTribunalTime } from "./tribunalTime.js"

// 방 설정 바꾸기 payload 만들기
export function buildUpdateRoomSettingsPayload({
  checks,
  ranges,
  roleComposition,
  specifiedRoleNightActionTimes,
  roomId,
  requestId,
  expectedSettingsVersion,
}) {
  // 구성 방식은 늘 직접 지정 (자동/직접을 합침, 사용자 결정 2026-12-05), 광대 수는 직업 수의 광대로 맞춤
  const roleCounts = pickRoleCounts(roleComposition, ranges?.["max-players"])

  const payload = {
    roomId,
    requestId,
    expectedSettingsVersion,
    accessType: checks?.["private-lobby"] ? "code" : "open",
    maxPlayers: ranges?.["max-players"],
    jokerCount: roleCounts.JOKER,
    roleCompositionMode: ROLE_COMPOSITION_MODES.CUSTOM,
    dayDiscussionTime: ranges?.["day-discussion-time"],
    dayVoteTime: ranges?.["day-vote-time"],
    nightActionTime: ranges?.["night-action-time"],
  }

  // 재판 시간은 낮 투표 시간과 다를 때만 실음 (안 실으면 서버가 낮 투표 시간을 씀)
  const tribunalTime = pickTribunalTime(ranges)
  if (tribunalTime !== null) payload.tribunalTime = tribunalTime

  // 직업별 밤 시간은 있을 때만 실음
  const roleNightActionTimes = collectSpecifiedRoleTimes(ranges, specifiedRoleNightActionTimes)
  if (roleNightActionTimes !== null) payload.roleNightActionTimes = roleNightActionTimes

  return { ...payload, roleCounts }
}
