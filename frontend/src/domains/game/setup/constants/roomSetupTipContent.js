// 방 설정 tip 본문 글: 정원별 추천 구성 줄(추천 표에서 만듦)·대제목·줄임말 풀이
// RoomSetupTipPanel·시험이 씀
import {
  CITIZEN_ROLE_LABEL,
  CUSTOM_ROLE_KEYS,
  CUSTOM_ROLE_LABELS,
  RECOMMENDED_ROLE_COUNTS,
} from "./roleComposition.js"
import { deriveCitizenCount } from "../utils/roleComposition.js"

// 중제목 (프레임 안 TIP 명패 아래)
export const ROOM_SETUP_TIP_HEADING = "정원별 추천 구성"

export function formatRoomSetupTipPlayerCount(maxPlayers) {
  return `${maxPlayers}명 :`
}

const shortOf = (label) => label.slice(0, 1)

function rolesTextFor(maxPlayers) {
  const counts = RECOMMENDED_ROLE_COUNTS[maxPlayers]
  const parts = CUSTOM_ROLE_KEYS
    .filter((key) => counts[key] > 0)
    .map((key) => `${shortOf(CUSTOM_ROLE_LABELS[key])}${counts[key]}`)
  const citizen = deriveCitizenCount(maxPlayers, counts)
  if (citizen > 0) parts.push(`${shortOf(CITIZEN_ROLE_LABEL)}${citizen}`)
  return parts.join(" · ")
}

export function buildRecommendedRoleLines() {
  return Object.keys(RECOMMENDED_ROLE_COUNTS)
    .map(Number)
    .sort((a, b) => a - b)
    .map((maxPlayers) => ({
      maxPlayers,
      rolesText: rolesTextFor(maxPlayers),
      // 시험·검색용 한 줄 (화면은 count·rolesText 분리)
      text: `${formatRoomSetupTipPlayerCount(maxPlayers)} ${rolesTextFor(maxPlayers)}`,
    }))
}

// 하단 명패 안: 광 광대 · 의 의사 · …
export const ROOM_SETUP_TIP_LEGEND = [...CUSTOM_ROLE_KEYS.map((key) => CUSTOM_ROLE_LABELS[key]), CITIZEN_ROLE_LABEL]
  .map((label) => `${shortOf(label)} ${label}`)
  .join(" · ")

export const ROOM_SETUP_TIP_LINES = Object.freeze(buildRecommendedRoleLines().map(Object.freeze))