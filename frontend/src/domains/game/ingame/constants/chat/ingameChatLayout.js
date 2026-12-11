// 채팅 글자·입력칸·목록·보내기 버튼 모양 (판 위·크게 보기·재판)
// 채팅 목록·줄·입력·보내기 버튼·채팅 내용 화면이 사용
import { CUSTOM_SCROLLBAR_HIDE_NATIVE_CLASS } from "../../../../../shared/constants/customScrollbarStyles.js"
import {
  INGAME_CHAT_MESSAGE_LIST_INSET,
  INGAME_CHAT_STATUS_LINE_INSET,
  INGAME_CHAT_TEXT_FIELD_INSET,
  INGAME_CHAT_TEXT_FIELD_INSET_WITH_TIMER,
  MSG_LIST_INSET_WITH_TIMER,
} from "./ingameChatBoardLayout.js"
import {
  CLOSEUP_INPUT_SHIFT_CLASS,
  CLOSEUP_INPUT_SINGLE_LINE_HEIGHT_CLASS,
  CLOSEUP_INPUT_VIEWPORT_FIXED_HEIGHT_CLASS,
  INGAME_CHAT_CLOSEUP_MESSAGE_LIST_INSET,
  INGAME_CHAT_CLOSEUP_MESSAGE_LIST_INSET_WITH_TIMER,
  CLOSEUP_SEND_BTN_CLASS,
  CLOSEUP_SEND_BTN_LABEL_CLASS,
  CLOSEUP_SEND_BTN_SHIFT_CLASS,
  INGAME_CHAT_CLOSEUP_STATUS_LINE_INSET,
  INGAME_CHAT_CLOSEUP_TEXT_FIELD_INSET,
  INGAME_CHAT_CLOSEUP_TEXT_FIELD_INSET_WITH_TIMER,
  CLOSEUP_TEXT_TYPOGRAPHY_CLASS,
  CLOSEUP_TEXT_WRAP_TRIM_CLASS,
} from "./ingameChatCloseupLayout.js"
import { CONTENT_SHIFT_LEFT_FRAME } from "./ingameChatFrameLayout.js"
import {
  TRIBUNAL_CHAT_INPUT_SHIFT_CLASS,
  TRIBUNAL_CHAT_INPUT_SINGLE_LINE_HEIGHT_CLASS,
  TRIBUNAL_CHAT_INPUT_VIEWPORT_FIXED_HEIGHT_CLASS,
  TRIBUNAL_CHAT_SEND_BTN_CLASS,
  TRIBUNAL_CHAT_SEND_BTN_LABEL_CLASS,
  TRIBUNAL_CHAT_SEND_BTN_SHIFT_CLASS,
  TRIBUNAL_CHAT_TEXT_SCALED_FONT_SIZE,
  TRIBUNAL_CHAT_TEXT_TYPOGRAPHY_CLASS,
  TRIBUNAL_CHAT_TEXT_TYPOGRAPHY_SCALED_CLASS,
  TRIBUNAL_CHAT_TEXT_WRAP_TRIM_CLASS,
} from "../tribunalPresentation/ingameTribunalPresentationChatLayout.js"

// 내용 미는 값도 같이 내보냄
export { CONTENT_SHIFT_LEFT_FRAME }

// 크게 보기·재판은 같은 자리 값을 씀
function isCloseupLikeVariant(variant) {
  return variant === "closeup" || variant === "tribunal"
}

// 판 위 채팅 기본 글자 모양 (갈색 종이 위라 가장 짙은 색이어야 읽힘, 리메이크 틀 아래쪽 바탕에서 #140c08은 대비 4.45라 검정 — 크게 보기·재판 글자는 그대로)
export const TEXT_TYPOGRAPHY_CLASS =
  "font-subheading text-[clamp(0.72rem,3.2cqi,0.92rem)] font-bold leading-[1.35] tracking-[0.04em] text-[#000]"

// 종류별 글자 모양 고르기
export function getInGameChatTextTypographyClass(variant = "board") {
  if (variant === "tribunal") return TRIBUNAL_CHAT_TEXT_TYPOGRAPHY_CLASS
  return variant === "closeup"
    ? CLOSEUP_TEXT_TYPOGRAPHY_CLASS
    : TEXT_TYPOGRAPHY_CLASS
}

// 설정 글자 크기 CSS 변수와 그 변수를 곱한 글자 모양
export const INGAME_CHAT_TEXT_SCALE_CSS_VAR = "--ingame-chat-text-scale"

const TEXT_TYPOGRAPHY_SCALED_CLASS =
  "font-subheading text-[clamp(calc(0.72rem*var(--ingame-chat-text-scale,1)),calc(3.2cqi*var(--ingame-chat-text-scale,1)),calc(0.92rem*var(--ingame-chat-text-scale,1)))] font-bold leading-[1.35] tracking-[0.04em] text-[#000]"

const CLOSEUP_TEXT_TYPOGRAPHY_SCALED_CLASS =
  "font-subheading text-[clamp(calc(0.95rem*var(--ingame-chat-text-scale,1)),calc(4.15cqi*var(--ingame-chat-text-scale,1)),calc(1.28rem*var(--ingame-chat-text-scale,1)))] font-bold leading-[1.35] tracking-[0.04em] text-[#140c08]"

// 클로즈업 목록(시각·닉·본문)만 입력칸보다 한 단계 크게
const CLOSEUP_MESSAGE_TEXT_TYPOGRAPHY_SCALED_CLASS =
  "font-subheading text-[clamp(calc(0.98rem*var(--ingame-chat-text-scale,1)),calc(4.35cqi*var(--ingame-chat-text-scale,1)),calc(1.34rem*var(--ingame-chat-text-scale,1)))] font-bold leading-[1.35] tracking-[0.04em] text-[#140c08]"

export const INGAME_CHAT_TEXT_SCALED_FONT_SIZE =
  "clamp(calc(0.72rem*var(--ingame-chat-text-scale,1)),calc(3.2cqi*var(--ingame-chat-text-scale,1)),calc(0.92rem*var(--ingame-chat-text-scale,1)))"

export const INGAME_CHAT_CLOSEUP_TEXT_SCALED_FONT_SIZE =
  "clamp(calc(0.95rem*var(--ingame-chat-text-scale,1)),calc(4.15cqi*var(--ingame-chat-text-scale,1)),calc(1.28rem*var(--ingame-chat-text-scale,1)))"

// 종류별 글자 크기 (설정 배율 반영)
export function getInGameChatScaledFontSize(variant = "board") {
  if (variant === "tribunal") return TRIBUNAL_CHAT_TEXT_SCALED_FONT_SIZE
  return variant === "closeup"
    ? INGAME_CHAT_CLOSEUP_TEXT_SCALED_FONT_SIZE
    : INGAME_CHAT_TEXT_SCALED_FONT_SIZE
}

// 종류별 글자 모양 (설정 배율 반영)
export function getInGameChatScaledTypographyClass(variant = "board") {
  if (variant === "tribunal") return TRIBUNAL_CHAT_TEXT_TYPOGRAPHY_SCALED_CLASS
  return variant === "closeup"
    ? CLOSEUP_TEXT_TYPOGRAPHY_SCALED_CLASS
    : TEXT_TYPOGRAPHY_SCALED_CLASS
}

function getInGameChatMessageScaledTypographyClass(variant = "board") {
  if (variant === "closeup") return CLOSEUP_MESSAGE_TEXT_TYPOGRAPHY_SCALED_CLASS
  return getInGameChatScaledTypographyClass(variant)
}

// 설정 글자 크기를 CSS 변수 값으로
export function getInGameChatTextScaleStyle(chatTextSize) {
  return { [INGAME_CHAT_TEXT_SCALE_CSS_VAR]: String(getInGameChatTextScale(chatTextSize)) }
}

// 글자 배율 범위
const CHAT_TEXT_SCALE_MIN = 0.6
const CHAT_TEXT_SCALE_MAX = 1

// 설정 글자 크기(0~100) → 배율, 숫자 아니면 1
export function getInGameChatTextScale(chatTextSize) {
  const n = Number(chatTextSize)
  if (!Number.isFinite(n)) return 1

  const clamped = Math.min(100, Math.max(0, n))
  const ratio = clamped / 100
  return CHAT_TEXT_SCALE_MIN + (CHAT_TEXT_SCALE_MAX - CHAT_TEXT_SCALE_MIN) * ratio
}

// 시간·입력칸·자리 글 모양 (종류별 글자 모양 붙임, 시간은 흐리게 하면 종이 위에서 안 보여 그대로)
export function getInGameChatMessageTimeClass(variant = "board") {
  return `shrink-0 ${MSG_READ_ONLY_CLASS} ${getInGameChatMessageScaledTypographyClass(variant)}`
}

export function getInGameChatInputClass(variant = "board") {
  return `block w-full resize-none border-0 bg-transparent p-0 outline-none placeholder:text-[#140c08] [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden ${getInGameChatScaledTypographyClass(variant)}`
}

export function getInGameChatInputPlaceholderClass(variant = "board") {
  return `pointer-events-none absolute inset-y-0 left-0 z-[1] flex items-center ${INPUT_WRAP_TRIM_CLASS} ${getInGameChatScaledTypographyClass(variant)} text-[#140c08]`
}

// 종류별 본문 오른쪽 여백
function getTextWrapTrimClass(variant = "board") {
  if (variant === "tribunal") return TRIBUNAL_CHAT_TEXT_WRAP_TRIM_CLASS
  return variant === "closeup"
    ? CLOSEUP_TEXT_WRAP_TRIM_CLASS
    : TEXT_WRAP_TRIM_CLASS
}

// 본문·보낸 사람 글 모양 (종류별 글자 모양 붙임)
export function getInGameChatMessageBodyClass(variant = "board") {
  return `min-w-0 box-border ${MSG_READ_ONLY_CLASS} ${getInGameChatMessageScaledTypographyClass(variant)} ${TEXT_WRAP_CLASS} ${getTextWrapTrimClass(variant)}`
}

export function getInGameChatMessageSenderClass(variant = "board") {
  return `shrink-0 ${MSG_READ_ONLY_CLASS} ${getInGameChatMessageScaledTypographyClass(variant)}`
}

// 종류별 한 줄 입력 높이·입력칸 고정 높이
function getInputSingleLineHeightClass(variant = "board") {
  if (variant === "tribunal") return TRIBUNAL_CHAT_INPUT_SINGLE_LINE_HEIGHT_CLASS
  return variant === "closeup"
    ? CLOSEUP_INPUT_SINGLE_LINE_HEIGHT_CLASS
    : INPUT_SINGLE_LINE_HEIGHT_CLASS
}

export function getInputViewportFixedHeightClass(variant = "board") {
  if (variant === "tribunal") return TRIBUNAL_CHAT_INPUT_VIEWPORT_FIXED_HEIGHT_CLASS
  return variant === "closeup"
    ? CLOSEUP_INPUT_VIEWPORT_FIXED_HEIGHT_CLASS
    : INPUT_VIEWPORT_FIXED_HEIGHT_CLASS
}

// 한 줄 입력 보기 칸 모양
export function getInputViewportSinglelineClass(variant = "board") {
  return `overflow-hidden box-border ${TEXT_WRAP_CLASS} ${INPUT_WRAP_TRIM_CLASS} ${getInputSingleLineHeightClass(variant)}`
}

// 판 위 채팅 줄바꿈·오른쪽 여백·입력 높이
export const TEXT_WRAP_CLASS =
  "whitespace-pre-wrap break-words [overflow-wrap:anywhere]"

export const TEXT_WRAP_TRIM_CLASS =
  "pr-[clamp(0.85rem,3.2cqi,1.35rem)]"

const INPUT_WRAP_TRIM_CLASS =
  "pr-[clamp(1.55rem,5.2cqi,2.45rem)]"

const INPUT_SINGLE_LINE_HEIGHT_CLASS =
  "max-h-[clamp(0.98rem,4.32cqi,1.26rem)]"

const INPUT_VIEWPORT_FIXED_HEIGHT_CLASS =
  "h-[clamp(1.68rem,6.85cqi,2.12rem)]"

// 입력칸 감싸기·빈칸/채움 정렬·자리 글·위쪽 흐림
export const INPUT_VIEWPORT_WRAP_BASE_CLASS =
  "relative min-w-0 flex-1 overflow-hidden"

export const INPUT_VIEWPORT_EMPTY_CLASS = "flex items-center"

export const INPUT_VIEWPORT_FILLED_CLASS =
  "flex flex-col justify-end"

export const INPUT_VIEWPORT_MASK_CLASS =
  "[mask-image:linear-gradient(to_bottom,transparent_0%,#000_22%,#000_100%)] [-webkit-mask-image:linear-gradient(to_bottom,transparent_0%,#000_22%,#000_100%)]"

export const INPUT_VIEWPORT_NO_MASK_CLASS =
  "[mask-image:none] [-webkit-mask-image:none]"

export const INPUT_VIEWPORT_MULTILINE_CLASS =
  `h-full min-h-0 overflow-y-auto overscroll-contain box-border ${TEXT_WRAP_CLASS} ${INPUT_WRAP_TRIM_CLASS}`

// 입력칸 왼쪽 띄움과 종류별 고르기
const INPUT_SHIFT_CLASS =
  "ml-[clamp(1.05rem,6cqi,2rem)]"

export function getInputShiftClass(variant = "board") {
  if (variant === "tribunal") return TRIBUNAL_CHAT_INPUT_SHIFT_CLASS
  return variant === "closeup"
    ? CLOSEUP_INPUT_SHIFT_CLASS
    : INPUT_SHIFT_CLASS
}

// 보내기 버튼 모양과 종류별 고르기
const SEND_BTN_SHIFT_CLASS =
  "-translate-x-[clamp(0.35rem,2.1cqi,0.65rem)]"

const SEND_BTN_CLASS =
  "interactive-scale relative block w-[clamp(3.05rem,17cqi,4.45rem)] shrink-0 cursor-pointer border-0 bg-transparent p-0"

const SEND_BTN_LABEL_CLASS =
  "pointer-events-none absolute inset-0 flex items-center justify-center font-subheading text-[clamp(0.54rem,2.95cqi,0.72rem)] font-bold text-[#f5f0e6] [text-shadow:0_1px_2px_rgba(0,0,0,0.8)]"

export function getSendBtnClass(variant = "board") {
  if (variant === "tribunal") return TRIBUNAL_CHAT_SEND_BTN_CLASS
  return variant === "closeup"
    ? CLOSEUP_SEND_BTN_CLASS
    : SEND_BTN_CLASS
}

export function getSendBtnLabelClass(variant = "board") {
  if (variant === "tribunal") return TRIBUNAL_CHAT_SEND_BTN_LABEL_CLASS
  return variant === "closeup"
    ? CLOSEUP_SEND_BTN_LABEL_CLASS
    : SEND_BTN_LABEL_CLASS
}

export function getSendBtnShiftClass(variant = "board") {
  if (variant === "tribunal") return TRIBUNAL_CHAT_SEND_BTN_SHIFT_CLASS
  return variant === "closeup"
    ? CLOSEUP_SEND_BTN_SHIFT_CLASS
    : SEND_BTN_SHIFT_CLASS
}

// 입력 줄·메시지 목록·메시지 줄 모양 (목록 위쪽은 흐리게)
export const TEXT_FIELD_ROW_CLASS =
  "absolute flex min-h-0 items-center gap-[clamp(0.15rem,1cqi,0.35rem)]"

// 밤 시민 채팅 닫힘 까닭 글·입력 줄 (가로·세로 가운데)
export const NIGHT_CHAT_CLOSED_ROW_CLASS =
  `${TEXT_FIELD_ROW_CLASS} justify-center`

// 밤 귀족 채팅 닫힘 안내 (입력칸 자리, 목록과 글자 크기 분리)
export function getNightChatClosedMsgClass(variant = "board") {
  return `text-center text-black ${getInGameChatScaledTypographyClass(variant)}`
}

export const MSG_LIST_CONTAINER_CLASS =
  "absolute min-h-0 [mask-image:linear-gradient(to_bottom,transparent_0%,#000_14%,#000_100%)] [-webkit-mask-image:linear-gradient(to_bottom,transparent_0%,#000_14%,#000_100%)]"

export const MSG_LIST_SCROLL_WRAP_CLASS =
  "relative h-full min-h-0 w-full overflow-hidden"

export const MSG_LIST_SCROLL_CLASS =
  `h-full min-h-0 cursor-grab select-none overflow-x-hidden overflow-y-auto overscroll-contain touch-none ${CUSTOM_SCROLLBAR_HIDE_NATIVE_CLASS}`

export const MSG_LIST_INNER_CLASS =
  "flex min-h-full select-none flex-col items-start gap-[0.52em] pl-[clamp(0.08rem,0.75cqi,0.18rem)] pt-[clamp(1.1rem,5.2cqi,1.65rem)] pb-[clamp(0.18rem,1cqi,0.28rem)]"

export const MSG_LIST_SPACER_CLASS =
  "min-h-0 flex-1 list-none"

const MSG_READ_ONLY_CLASS = "select-none"

export const MSG_ROW_CLASS =
  `flex min-w-0 list-none items-start gap-[0.25em] ${MSG_READ_ONLY_CLASS}`

// 종류별 목록·입력·상태 줄 자리 (판 위 목록은 채팅 틀 안 타이머 켜면 내려감)
export function getMsgListInset(variant = "board", options = {}) {
  const { withEmbeddedPhaseTimer = false } = options
  if (isCloseupLikeVariant(variant)) {
    return withEmbeddedPhaseTimer
      ? INGAME_CHAT_CLOSEUP_MESSAGE_LIST_INSET_WITH_TIMER
      : INGAME_CHAT_CLOSEUP_MESSAGE_LIST_INSET
  }
  if (withEmbeddedPhaseTimer) {
    return MSG_LIST_INSET_WITH_TIMER
  }
  return INGAME_CHAT_MESSAGE_LIST_INSET
}

// 종류·타이머 유무에 맞는 입력 줄 자리 고르기
export function getTextFieldInset(variant = "board", options = {}) {
  const { withEmbeddedPhaseTimer = false } = options
  if (isCloseupLikeVariant(variant)) {
    return withEmbeddedPhaseTimer
      ? INGAME_CHAT_CLOSEUP_TEXT_FIELD_INSET_WITH_TIMER
      : INGAME_CHAT_CLOSEUP_TEXT_FIELD_INSET
  }
  return withEmbeddedPhaseTimer
    ? INGAME_CHAT_TEXT_FIELD_INSET_WITH_TIMER
    : INGAME_CHAT_TEXT_FIELD_INSET
}

export function getStatusLineInset(variant = "board") {
  return isCloseupLikeVariant(variant)
    ? INGAME_CHAT_CLOSEUP_STATUS_LINE_INSET
    : INGAME_CHAT_STATUS_LINE_INSET
}

// 상태 줄 감싸기
export const STATUS_LINE_WRAP_CLASS =
  "absolute flex items-center justify-center"
