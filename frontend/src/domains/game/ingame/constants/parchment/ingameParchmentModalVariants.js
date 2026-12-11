// 양피지 창 종류별 설정: 덮개·판·이름·틀·확인 버튼·움직임
// 양피지 창 부품(Base·Animated)과 시험이 사용
import {
  CONFIRM_BTN_CLASS_RAISED_FOCUS,
  CONFIRM_BTN_CLASS_TIGHT,
} from "./ingameParchmentConfirmButton.js"
import {
  DEAD_CHOICE_PARCHMENT_CONTENT_CLASS,
  DEAD_CHOICE_PARCHMENT_FALLBACK_CONTENT_CLASS,
  DEAD_CHOICE_PARCHMENT_FALLBACK_FRAME_CLASS,
  DEAD_CHOICE_PARCHMENT_FRAME_CLASS,
} from "./ingameDeadParticipantChoiceLayout.js"
import { CUSTOM_SCROLLBAR_HIDE_NATIVE_CLASS } from "../../../../../shared/constants/customScrollbarStyles.js"
import {
  FALLBACK_CONTENT_CLASS,
  FALLBACK_FRAME_CLASS,
  FRAME_CLASS,
} from "./ingameParchmentLayout.js"

// 역할 보기 창 틀 (일반 양피지보다 큼 — 스탠딩이 테두리 밖으로 나오지 않게)
const ROLE_REVEAL_PARCHMENT_FRAME_CLASS =
  "pointer-events-auto relative aspect-[3/2] w-[min(54rem,96vw,172svh)] select-none"

const ROLE_REVEAL_PARCHMENT_FALLBACK_FRAME_CLASS =
  "pointer-events-auto relative w-[min(54rem,96vw)] rounded-lg border border-[#6b4321] bg-gradient-to-b from-[#f3e5bd] via-[#e7d19f] to-[#c9a05f] shadow-[0_20px_60px_rgba(0,0,0,0.55)]"

// 위쪽 여백을 줄여 글·스탠딩·확인 버튼 전체를 양피지 안에서 위로 (아래 여백은 넉넉히)
const ROLE_REVEAL_PARCHMENT_CONTENT_CLASS =
  `absolute inset-x-[16%] top-[14%] bottom-[19%] flex flex-col items-center justify-start gap-2 overflow-y-auto overscroll-contain text-center text-[#3a1a0c] ${CUSTOM_SCROLLBAR_HIDE_NATIVE_CLASS}`

const ROLE_REVEAL_PARCHMENT_FALLBACK_CONTENT_CLASS =
  `${FALLBACK_CONTENT_CLASS} !justify-start !pt-6 !pb-7`

// 알림 창 틀·내용·확인 버튼 (보통보다 크고 넘치면 자름)
const NOTIFS_PARCHMENT_FRAME_CLASS =
  "pointer-events-auto relative aspect-[3/2] w-[min(48rem,94vw,150svh)] select-none"

const NOTIFS_PARCHMENT_FALLBACK_FRAME_CLASS =
  "pointer-events-auto relative w-[min(48rem,94vw)] rounded-lg border border-[#6b4321] bg-gradient-to-b from-[#f3e5bd] via-[#e7d19f] to-[#c9a05f] shadow-[0_20px_60px_rgba(0,0,0,0.55)]"

const NOTIFS_PARCHMENT_CONTENT_CLASS =
  "absolute inset-x-[15%] inset-y-[13.5%] flex flex-col items-center gap-[clamp(0.25rem,0.8vw,0.5rem)] overflow-hidden text-center text-[#3a1a0c]"

const NOTIFS_PARCHMENT_FALLBACK_CONTENT_CLASS =
  "flex max-h-[80svh] flex-col items-center gap-[clamp(0.25rem,0.8vw,0.5rem)] overflow-hidden px-6 py-7 text-center text-[#3a1a0c]"

const NOTIFS_CONFIRM_BTN_CLASS =
  `${CONFIRM_BTN_CLASS_RAISED_FOCUS} shrink-0`

// 창 종류별 설정 (역할 보기·단계 안내·밤 차례·알림 등 7개)
const MODAL_VARIANTS = Object.freeze({
  roleReveal: Object.freeze({
    animation: "parchment-unfold",
    backdropClass:
      "fixed inset-0 z-[55] cursor-default border-0 bg-black/65 p-0",
    wrapClass:
      "pointer-events-none fixed inset-0 z-[56] flex items-center justify-center px-[clamp(0.75rem,4vw,2rem)] py-[clamp(1rem,4vh,2rem)]",
    panelClass: "pointer-events-auto relative",
    dialogLabel: "내 역할 보기",
    backdropLabel: "내 역할 보기 닫기",
    parchmentFrameClass: ROLE_REVEAL_PARCHMENT_FRAME_CLASS,
    parchmentFallbackFrameClass: ROLE_REVEAL_PARCHMENT_FALLBACK_FRAME_CLASS,
    parchmentContentBaseClass: ROLE_REVEAL_PARCHMENT_CONTENT_CLASS,
    parchmentFallbackContentBaseClass: ROLE_REVEAL_PARCHMENT_FALLBACK_CONTENT_CLASS,
    parchmentContentClass: "gap-[clamp(0.35rem,1vw,0.55rem)]",
    confirmButtonClass: CONFIRM_BTN_CLASS_TIGHT,
    focusConfirmOnMount: false,
  }),
  phaseEntrance: Object.freeze({
    animation: "none",
    backdropClass:
      "fixed inset-0 z-[60] cursor-default border-0 bg-black/70 p-0",
    wrapClass:
      "pointer-events-none fixed inset-0 z-[61] flex items-center justify-center overflow-hidden px-[clamp(0.5rem,3vw,2rem)] py-[clamp(0.5rem,3vh,2rem)]",
    panelClass: "pointer-events-auto relative max-w-full",
    dialogLabel: "단계 전환 안내",
    backdropLabel: "단계 전환 안내 닫기",
    parchmentFrameClass: FRAME_CLASS,
    parchmentFallbackFrameClass: FALLBACK_FRAME_CLASS,
    parchmentContentClass: "",
    confirmButtonClass: CONFIRM_BTN_CLASS_RAISED_FOCUS,
    focusConfirmOnMount: true,
  }),
  nightTurn: Object.freeze({
    animation: "scale",
    backdropClass:
      "fixed inset-0 z-[60] cursor-default border-0 bg-black/70 p-0",
    wrapClass:
      "pointer-events-none fixed inset-0 z-[61] flex items-center justify-center px-[clamp(0.75rem,4vw,2rem)] py-[clamp(1rem,4vh,2rem)]",
    panelClass: "pointer-events-auto relative",
    dialogLabel: "밤 역할 안내",
    backdropLabel: "밤 안내 닫기",
    parchmentFrameClass: FRAME_CLASS,
    parchmentFallbackFrameClass: FALLBACK_FRAME_CLASS,
    parchmentContentClass: "",
    confirmButtonClass: CONFIRM_BTN_CLASS_TIGHT,
    focusConfirmOnMount: false,
  }),
  notifications: Object.freeze({
    animation: "none",
    backdropClass: "fixed inset-0 z-[70] w-full cursor-default border-0 bg-black/70 p-0",
    wrapClass:
      "pointer-events-none fixed inset-0 z-[71] flex items-center justify-center overflow-hidden px-[clamp(0.5rem,3vw,2rem)] py-[clamp(0.5rem,3vh,2rem)]",
    panelClass: "pointer-events-auto max-w-full",
    dialogLabel: "알림",
    backdropLabel: "알림 닫기",
    parchmentFrameClass: NOTIFS_PARCHMENT_FRAME_CLASS,
    parchmentFallbackFrameClass: NOTIFS_PARCHMENT_FALLBACK_FRAME_CLASS,
    parchmentContentBaseClass: NOTIFS_PARCHMENT_CONTENT_CLASS,
    parchmentFallbackContentBaseClass: NOTIFS_PARCHMENT_FALLBACK_CONTENT_CLASS,
    parchmentContentClass: "",
    confirmButtonClass: NOTIFS_CONFIRM_BTN_CLASS,
    focusConfirmOnMount: true,
  }),
  nightPrivateResult: Object.freeze({
    animation: "none",
    backdropClass: "fixed inset-0 z-[65] w-full cursor-default bg-black/70",
    wrapClass:
      "pointer-events-none fixed inset-0 z-[66] flex items-center justify-center overflow-hidden px-[clamp(0.5rem,3vw,2rem)] py-[clamp(0.5rem,3vh,2rem)]",
    panelClass: "pointer-events-auto max-w-full",
    dialogLabel: "밤 조사 결과",
    backdropLabel: "밤 조사 결과 닫기",
    parchmentFrameClass: FRAME_CLASS,
    parchmentFallbackFrameClass: FALLBACK_FRAME_CLASS,
    parchmentContentClass: "",
    confirmButtonClass: CONFIRM_BTN_CLASS_RAISED_FOCUS,
    focusConfirmOnMount: true,
  }),
  deadParticipantChoice: Object.freeze({
    animation: "none",
    backdropClass: "absolute inset-0 z-[68] w-full cursor-default border-0 bg-black/70 p-0",
    wrapClass:
      "pointer-events-none absolute inset-0 z-[69] flex items-center justify-center overflow-hidden px-[clamp(0.5rem,3vw,2rem)] py-[clamp(0.5rem,3vh,2rem)]",
    panelClass: "pointer-events-auto max-w-full",
    dialogLabel: "사망 후 선택",
    backdropLabel: "사망 후 선택",
    parchmentFrameClass: DEAD_CHOICE_PARCHMENT_FRAME_CLASS,
    parchmentFallbackFrameClass: DEAD_CHOICE_PARCHMENT_FALLBACK_FRAME_CLASS,
    parchmentContentClass: "",
    parchmentContentBaseClass: DEAD_CHOICE_PARCHMENT_CONTENT_CLASS,
    parchmentFallbackContentBaseClass: DEAD_CHOICE_PARCHMENT_FALLBACK_CONTENT_CLASS,
    confirmButtonClass: CONFIRM_BTN_CLASS_RAISED_FOCUS,
    focusConfirmOnMount: false,
    dismissOnBackdrop: false,
    trapFocusInDialog: true,
  }),
  deadParticipantChoiceMobile: Object.freeze({
    animation: "none",
    backdropClass:
      "fixed inset-0 z-[68] w-full cursor-default border-0 bg-black/70 p-0 safe-pt safe-pb",
    wrapClass:
      "pointer-events-none fixed inset-0 z-[69] flex items-center justify-center overflow-hidden px-0 py-[clamp(0.25rem,2vh,1rem)]",
    panelClass: "pointer-events-auto flex w-full max-w-full justify-center",
    dialogLabel: "사망 후 선택",
    backdropLabel: "사망 후 선택",
    parchmentFrameClass: DEAD_CHOICE_PARCHMENT_FRAME_CLASS,
    parchmentFallbackFrameClass: DEAD_CHOICE_PARCHMENT_FALLBACK_FRAME_CLASS,
    parchmentContentClass: "",
    parchmentContentBaseClass: DEAD_CHOICE_PARCHMENT_CONTENT_CLASS,
    parchmentFallbackContentBaseClass: DEAD_CHOICE_PARCHMENT_FALLBACK_CONTENT_CLASS,
    confirmButtonClass: CONFIRM_BTN_CLASS_RAISED_FOCUS,
    focusConfirmOnMount: false,
    dismissOnBackdrop: false,
    trapFocusInDialog: true,
  }),
  gameStartBlocked: Object.freeze({
    animation: "none",
    backdropClass: "absolute inset-0 z-40 w-full cursor-default border-0 bg-black/70 p-0",
    wrapClass:
      "pointer-events-none absolute inset-0 z-[41] flex items-center justify-center overflow-hidden px-[clamp(0.5rem,3vw,2rem)] py-[clamp(0.5rem,3vh,2rem)]",
    panelClass: "pointer-events-auto max-w-full",
    dialogLabel: "게임 시작 불가",
    backdropLabel: "게임 시작 불가 안내 닫기",
    parchmentFrameClass: FRAME_CLASS,
    parchmentFallbackFrameClass: FALLBACK_FRAME_CLASS,
    parchmentContentClass: "",
    confirmButtonClass: CONFIRM_BTN_CLASS_RAISED_FOCUS,
    focusConfirmOnMount: true,
  }),
  emoticonPaletteSave: Object.freeze({
    animation: "none",
    backdropClass: "fixed inset-0 z-[80] w-full cursor-default border-0 bg-black/70 p-0",
    wrapClass:
      "pointer-events-none fixed inset-0 z-[81] flex items-center justify-center overflow-hidden px-[clamp(0.5rem,3vw,2rem)] py-[clamp(0.5rem,3vh,2rem)]",
    panelClass: "pointer-events-auto max-w-full",
    dialogLabel: "팔레트 저장",
    backdropLabel: "팔레트 저장 안내 닫기",
    parchmentFrameClass: FRAME_CLASS,
    parchmentFallbackFrameClass: FALLBACK_FRAME_CLASS,
    parchmentContentClass: "",
    confirmButtonClass: CONFIRM_BTN_CLASS_RAISED_FOCUS,
    focusConfirmOnMount: true,
  }),
  roomSetupTip: Object.freeze({
    animation: "none",
    backdropClass: "fixed inset-0 z-[90] w-full cursor-default border-0 bg-black/70 p-0",
    wrapClass:
      "pointer-events-none fixed inset-0 z-[91] flex items-center justify-center overflow-hidden px-[clamp(0.5rem,3vw,2rem)] py-[clamp(0.5rem,3vh,2rem)]",
    panelClass: "pointer-events-auto max-w-full",
    dialogLabel: "tip",
    backdropLabel: "방 설정 도움말 닫기",
    parchmentFrameClass: FRAME_CLASS,
    parchmentFallbackFrameClass: FALLBACK_FRAME_CLASS,
    parchmentContentClass: "",
    confirmButtonClass: CONFIRM_BTN_CLASS_RAISED_FOCUS,
    focusConfirmOnMount: true,
  }),
  interstitialAd: Object.freeze({
    animation: "none",
    backdropClass: "fixed inset-0 z-[120] cursor-default border-0 bg-black/82 p-0",
    wrapClass:
      "pointer-events-none fixed inset-0 z-[121] flex items-center justify-center overflow-hidden px-4 safe-pt safe-pb safe-px",
    panelClass: "pointer-events-auto max-w-full",
    dialogLabel: "광고",
    backdropLabel: "광고 닫기",
    parchmentFrameClass: FRAME_CLASS,
    parchmentFallbackFrameClass: FALLBACK_FRAME_CLASS,
    parchmentContentClass: "",
    confirmButtonClass: CONFIRM_BTN_CLASS_RAISED_FOCUS,
    focusConfirmOnMount: true,
  }),
})

// 종류 이름으로 설정 꺼내기
export function getInGameParchmentModalVariant(variantKey) {
  const variant = MODAL_VARIANTS[variantKey]
  // 없는 종류면 바로 오류 (설정 빠뜨린 걸 일찍 알게)
  if (!variant) {
    throw new Error(`Unknown ingame parchment modal variant: ${variantKey}`)
  }
  return variant
}
