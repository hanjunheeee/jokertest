// 행동 패널 모양·문구와 밤 행동 종류·이름 고르기
// 단계 버튼 줄·재판 연출·행동 패널 훅·카드 메뉴 유틸·모바일 행동 줄이 사용

// 행동 패널 모양 (단계 버튼 줄이 BTN_CLASS·BTN_ROW_CLASS를 씀)
export const PANEL_CLASS =
  "absolute bottom-[clamp(0.75rem,2vh,1.25rem)] left-[clamp(0.75rem,2vw,1.25rem)] z-30 w-[min(24rem,calc(100vw-1.5rem))] rounded-md border border-[#d8b982]/55 bg-black/72 p-3 text-[#f8ead2] shadow-[0_12px_36px_rgba(0,0,0,0.5)] backdrop-blur-sm"

export const HEADER_CLASS =
  "flex items-center justify-between gap-3 border-b border-[#d8b982]/25 pb-2"

export const TITLE_CLASS = "text-sm font-semibold tracking-normal text-[#ffe2ad]"

export const META_CLASS = "text-[0.7rem] leading-tight text-[#cdbb9e]"

export const SECTION_CLASS = "mt-3 space-y-2"

export const BTN_ROW_CLASS = "flex flex-wrap gap-2"

export const ERROR_TEXT_CLASS = "text-[0.7rem] leading-snug text-[#ff9d8d]"

export const BTN_CLASS =
  "min-h-8 rounded border border-[#d8b982]/35 bg-[#2b1c15]/85 px-3 py-1.5 text-xs text-[#f8ead2] transition hover:border-[#f3d28d] hover:bg-[#53321f] disabled:cursor-not-allowed disabled:opacity-40"

// 역할별로 밤 행동을 시작하는 dayIndex (마녀사냥꾼만 늦게 시작)
const NIGHT_ACTION_MIN_DAY_INDEX = Object.freeze({
  JOKER: 0,
  DOCTOR: 0,
  GUARD: 0,
  WITCH_HUNTER: 2,
})

// 밤 행동이 있는 역할이고 시작 날이 됐는지
function isNightActionEligible(role, dayIndex) {
  const minDayIndex = NIGHT_ACTION_MIN_DAY_INDEX[role]
  return minDayIndex !== undefined && dayIndex >= minDayIndex
}

// 역할 → 서버에 보낼 밤 행동 종류 (못 하는 날이면 null)
export function getInGameNightActionType(role, dayIndex) {
  if (!isNightActionEligible(role, dayIndex)) return null
  if (role === "DOCTOR") return "PROTECT"
  if (role === "JOKER") return "ASSASSINATE"
  if (role === "GUARD") return "INVESTIGATE"
  if (role === "WITCH_HUNTER") return "CONFIRM"
  return null
}

// 역할 → 밤 행동 버튼 이름 (못 하는 날이면 null)
export function getInGameNightActionLabel(role, dayIndex) {
  if (!isNightActionEligible(role, dayIndex)) return null
  if (role === "DOCTOR") return "보호"
  if (role === "JOKER") return "암살"
  if (role === "GUARD") return "조사"
  if (role === "WITCH_HUNTER") return "확인"
  return null
}

// 역할 → 밤 차례 명패·시간 바 상태 글 (의사는 "치료", 버튼 이름 "보호"와 다름)
export function getInGameNightTimebarActionLabel(role, dayIndex) {
  if (!isNightActionEligible(role, dayIndex)) return null
  if (role === "DOCTOR") return "치료"
  if (role === "JOKER") return "암살"
  if (role === "GUARD") return "조사"
  if (role === "WITCH_HUNTER") return "확인"
  return null
}

// 자기 자신을 고를 수 있는 밤 행동 (의사 보호만)
export function isSelfTargetAllowedForNightAction(role) {
  return role === "DOCTOR"
}

// 재판 투표 버튼 이름과 안내 글 (재판 판정 단추는 없어짐, 표가 다 차면 서버가 5초 뒤 판정)
export const TRIBUNAL_VOTE_GUILTY_LABEL = "유죄"
export const TRIBUNAL_VOTE_NOT_GUILTY_LABEL = "무죄"
export const TRIBUNAL_DEFENDANT_NOTICE = "당신은 피고인입니다. 투표할 수 없습니다."
export const TRIBUNAL_VOTE_SUBMITTED_NOTICE = "투표가 완료되었습니다."
export const TRIBUNAL_DEAD_NOTICE = "사망한 참가자는 투표할 수 없습니다."

// 낮 토론·투표 준비 버튼 이름과 안내 글
export const DAY_DISCUSSION_NOTICE = "토론 중입니다. 투표는 아직 열리지 않았습니다."
export const DAY_VOTE_READY_LABEL = "투표 시작 준비"
export const DAY_VOTE_READY_SENDING_LABEL = "준비 중..."
export const DAY_VOTE_READY_DONE_LABEL = "준비 완료"

// 끊긴 채 눌렀을 때 글: 낮 표·토론 준비·밤 고르기·재판 표가 같이 씀 (누른 것은 안 나감, 사용자 결정 2026-11-16)
export const ACTION_DISCONNECTED_TEXT = "연결이 끊겼습니다. 다시 연결된 뒤 눌러 주세요."

