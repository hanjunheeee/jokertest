// 방 설정 폼 항목 id와 서버 설정 키 짝, 폼 오류 코드
// roomSettingsForm 계산 파일·입구·useNightTimeEdits·GameSetupPanel이 씀
import {
  GENERAL_GAME_SETUP,
  MEETING_GAME_SETUP,
  ROLE_NIGHT_ACTION_TIME_OPTIONS,
} from "./gameSetupOptions.js"

// 전체 밤 행동 시간 항목 id (직업별 밤 시간의 기본값)
export const OVERALL_NIGHT_ACTION_TIME_ID = "night-action-time"

// 정원 항목 id (바꾸면 직업 구성을 추천 구성으로 다시 채움)
export const MAX_PLAYERS_ID = "max-players"

// 낮 투표 시간·재판 시간 항목 id (재판 시간은 서버 칸이 없을 수 있어 아래 짝 표 밖에서 따로 다룸)
export const DAY_VOTE_TIME_ID = "day-vote-time"
export const TRIBUNAL_TIME_ID = "tribunal-time"
export const TRIBUNAL_TIME_SETTING_KEY = "tribunalTime"

// 숫자 고르기 항목 id → 서버 설정 키
export const RANGE_ID_TO_SETTING_KEY = Object.freeze({
  [MAX_PLAYERS_ID]: "maxPlayers",
  "day-discussion-time": "dayDiscussionTime",
  "day-vote-time": "dayVoteTime",
  [OVERALL_NIGHT_ACTION_TIME_ID]: "nightActionTime",
})

// 체크 항목 id → 서버 설정 키, 지금은 없음 (코드로만 참가는 공개 방식이라 따로 다룸)
// 짝표는 남겨 둠: 폼 상태 계산이 이 이름으로 부름
export const CHECK_ID_TO_SETTING_KEY = Object.freeze({})

// 방을 만든 뒤엔 바꿀 수 없는 항목 (편집 모드에서 숨김), 지금은 없음
// 목록은 남겨 둠: PC·모바일 설정 패널이 이 이름으로 부름
export const NON_EDITABLE_SETUP_ITEM_IDS = Object.freeze([])

// 두 탭 항목 전부
export const ALL_SETUP_ITEMS = [...GENERAL_GAME_SETUP, ...MEETING_GAME_SETUP]

// 직업 ↔ 직업별 밤 시간 항목 id
export const ROLE_TO_NIGHT_TIME_ID = Object.freeze(
  Object.fromEntries(ROLE_NIGHT_ACTION_TIME_OPTIONS.map(({ role, id }) => [role, id])),
)

// 직업별 밤 시간 항목 id → 직업
export const NIGHT_TIME_ID_TO_ROLE = Object.freeze(
  Object.fromEntries(ROLE_NIGHT_ACTION_TIME_OPTIONS.map(({ role, id }) => [id, role])),
)

// 폼 오류 코드
export const ERROR_CODES = Object.freeze({
  NOT_OBJECT: "NOT_OBJECT",
  INVALID_ACCESS_TYPE: "INVALID_ACCESS_TYPE",
  MISSING_FIELD: "MISSING_FIELD",
  OUT_OF_RANGE: "OUT_OF_RANGE",
  INVALID_ROLE_COUNTS: "INVALID_ROLE_COUNTS",
  INVALID_ROLE_MODE: "INVALID_ROLE_MODE",
})

// 숫자 고르기 항목 id → 항목 정의 (최소·최대·간격 보기용)
export const STEPPER_ITEMS_BY_ID = Object.freeze(Object.fromEntries(
  [...GENERAL_GAME_SETUP, ...MEETING_GAME_SETUP]
    .filter((item) => item.type === "stepper")
    .map((item) => [item.id, item]),
))
