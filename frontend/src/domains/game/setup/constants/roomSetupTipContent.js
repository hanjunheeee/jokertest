// 방 설정 tip 본문 글: 정원별 추천 구성 줄(추천 표에서 만듦)·머리 글·줄임말 풀이
// PC RoomSetupTipHoverGuide·모바일 RoomSetupTipClickGuide가 빈 본문 칸에 넣음, 시험도 씀
import {
  CITIZEN_ROLE_LABEL,
  CUSTOM_ROLE_KEYS,
  CUSTOM_ROLE_LABELS,
  RECOMMENDED_ROLE_COUNTS,
} from "./roleComposition.js"
import { deriveCitizenCount } from "../utils/roleComposition.js"

// 머리 글 (tip 대제목 "[tip]" 바로 아래)
export const ROOM_SETUP_TIP_HEADING = "정원별 추천 구성"

// 직업 줄임말 = 직업 이름 첫 글자 (예: 마녀사냥꾼 → 마, 귀족 → 귀)
const shortOf = (label) => label.slice(0, 1)

// 정원별 한 줄 (0명인 직업은 뺌, 귀족은 남는 자리)
// 예: buildRecommendedRoleLines()[0] → { maxPlayers: 5, text: "5명: 광1 의1 귀3" }
// 칸이 좁아(PC 팝오버 3:2) 직업 이름은 첫 글자만 씀, 풀이는 ROOM_SETUP_TIP_LEGEND
export function buildRecommendedRoleLines() {
  return Object.keys(RECOMMENDED_ROLE_COUNTS)
    .map(Number)
    .sort((a, b) => a - b)
    .map((maxPlayers) => {
      const counts = RECOMMENDED_ROLE_COUNTS[maxPlayers]
      const parts = CUSTOM_ROLE_KEYS
        .filter((key) => counts[key] > 0)
        .map((key) => `${shortOf(CUSTOM_ROLE_LABELS[key])}${counts[key]}`)
      const citizen = deriveCitizenCount(maxPlayers, counts)
      if (citizen > 0) parts.push(`${shortOf(CITIZEN_ROLE_LABEL)}${citizen}`)
      return { maxPlayers, text: `${maxPlayers}명: ${parts.join(" ")}` }
    })
}

// 줄임말 풀이 (예: "광 광대 · 의 의사 · 경 경비원 · 마 마녀사냥꾼 · 귀 귀족")
export const ROOM_SETUP_TIP_LEGEND = [...CUSTOM_ROLE_KEYS.map((key) => CUSTOM_ROLE_LABELS[key]), CITIZEN_ROLE_LABEL]
  .map((label) => `${shortOf(label)} ${label}`)
  .join(" · ")

// 화면에 넣을 줄 묶음 (계산은 한 번만)
export const ROOM_SETUP_TIP_LINES = Object.freeze(buildRecommendedRoleLines().map(Object.freeze))
