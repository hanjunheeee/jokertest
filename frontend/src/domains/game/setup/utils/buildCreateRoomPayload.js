// 설정 폼 값 → 방 만들기 요청 payload
// 게임 설정 화면(GameSetupPanel)·모바일 useSetupForm이 씀
import { CUSTOM_ROLE_KEYS, ROLE_COMPOSITION_MODES } from "../constants/roleComposition.js"
import { recommendedOrDefaultRoleCounts } from "./roleComposition.js"
import { isPlainObject } from "../../shared/utils/valueChecks.js"
import { collectSpecifiedRoleTimes } from "./roomSettingsForm/nightTimes.js"
import { pickTribunalTime } from "./roomSettingsForm/tribunalTime.js"

// 폼의 직업 수 → 보낼 직업 수 (지정할 직업만, 순서 고정)
// 직업 수가 없으면(옛 자동 값·구성 없이 부름) 그 정원의 추천 구성 (서버가 자동 요청을 바꾸는 것과 같음)
export function pickRoleCounts(roleComposition, maxPlayers) {
  const source = isPlainObject(roleComposition?.roleCounts)
    ? roleComposition.roleCounts
    : recommendedOrDefaultRoleCounts(maxPlayers)
  const roleCounts = {}
  for (const key of CUSTOM_ROLE_KEYS) roleCounts[key] = source[key]
  return roleCounts
}

// 방 만들기 payload 만들기
export function buildCreateRoomPayload({ checks, ranges, roleComposition, specifiedRoleNightActionTimes }) {
  // 구성 방식은 늘 직접 지정 (자동/직접을 합침, 사용자 결정 2026-12-05), 광대 수는 직업 수의 광대로 맞춤
  const roleCounts = pickRoleCounts(roleComposition, ranges["max-players"])

  const payload = {
    accessType: checks["private-lobby"] ? "code" : "open",
    maxPlayers: ranges["max-players"],
    jokerCount: roleCounts.JOKER,
    dayDiscussionTime: ranges["day-discussion-time"],
    dayVoteTime: ranges["day-vote-time"],
    nightActionTime: ranges["night-action-time"],
    roleCompositionMode: ROLE_COMPOSITION_MODES.CUSTOM,
    roleCounts,
  }

  // 재판 시간은 낮 투표 시간과 다를 때만 실음 (안 실으면 서버가 낮 투표 시간을 씀)
  const tribunalTime = pickTribunalTime(ranges)
  if (tribunalTime !== null) payload.tribunalTime = tribunalTime

  // 직업별 밤 시간은 있을 때만 실음
  const roleNightActionTimes = collectSpecifiedRoleTimes(ranges, specifiedRoleNightActionTimes)
  if (roleNightActionTimes !== null) payload.roleNightActionTimes = roleNightActionTimes

  return payload
}
