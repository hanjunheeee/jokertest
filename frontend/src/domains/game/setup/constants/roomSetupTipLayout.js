// 방 설정·방 만들기 화면 tip(퀘스천마크) 버튼·양피지 안내 모양
// RoomSetupTip* 컴포넌트와 모바일 시트가 씀
import { CUSTOM_SCROLLBAR_HIDE_NATIVE_CLASS } from "../../../../shared/constants/customScrollbarStyles.js"
import {
  CONTENT_CLASS,
  FALLBACK_CONTENT_CLASS,
  FALLBACK_FRAME_CLASS,
  FRAME_CLASS,
} from "../../ingame/constants/parchment/ingameParchmentLayout.js"

// PC 호버 양피지 본문 칸: 정원별 추천 구성 8줄(머리 1 + 5~10명 6 + 풀이 1)이 양피지 그림 안에 다 들게
// 글 15px·줄 간격 1.25, 아래 여백 12% (양피지 그림 아래 끝 ≈ 틀 높이 84%)
const POPOVER_CONTENT_CLASS =
  `absolute inset-0 flex flex-col items-center justify-start gap-2 overflow-y-auto overscroll-contain px-[16%] pt-[14%] pb-[12%] text-center text-[0.9375rem] leading-[1.25] text-[#3a1a0c] ${CUSTOM_SCROLLBAR_HIDE_NATIVE_CLASS}`

export const ROOM_SETUP_TIP_BUTTON_SRC = "/button/퀘스천마크 버튼.png"

export const ROOM_SETUP_TIP_TITLE = "[tip]"

export const ROOM_SETUP_TIP_TITLE_PLATE_SRC = "/frame/탑레벨 프레임_1_.webp"

export const ROOM_SETUP_TIP_TITLE_WRAP_CLASS = "relative w-full shrink-0"

// PC 호버 양피지: 탑레벨 판 세로 위치
export const ROOM_SETUP_TIP_TITLE_WRAP_POPOVER_CLASS =
  "relative w-full shrink-0 -mt-[clamp(0.25rem,0.55vh,0.4rem)]"

export const ROOM_SETUP_TIP_TITLE_PLATE_CLASS = "block h-auto w-full select-none"

export const ROOM_SETUP_TIP_TITLE_TEXT_CLASS =
  "pointer-events-none absolute inset-0 flex items-start justify-center px-[12%] pt-[3.8%] font-display text-[clamp(0.88rem,1.35vw,1.08rem)] font-medium leading-none tracking-normal text-[#f5f0e6] antialiased [text-shadow:0_1px_2px_rgba(0,0,0,0.85)]"

export const ROOM_SETUP_TIP_TITLE_TEXT_POPOVER_CLASS =
  "pointer-events-none absolute inset-0 flex items-start justify-center px-[12%] pt-[3.35%] font-display text-[clamp(0.88rem,1.35vw,1.08rem)] font-medium leading-none tracking-normal text-[#f5f0e6] antialiased [text-shadow:0_1px_2px_rgba(0,0,0,0.85)]"

export const ROOM_SETUP_TIP_TRIGGER_LABEL = "방 설정 도움말"

// 설정 목록 영역 좌측 상단 (PC, 옛 자리 — 모바일 chrome만)
export const ROOM_SETUP_TIP_ANCHOR_PC_CLASS =
  "pointer-events-none absolute z-30 top-[clamp(0.35rem,1.2vh,0.75rem)] left-[clamp(0.15rem,0.65vw,0.45rem)]"

// '최대 플레이어 수' 제목 옆 (PC·모바일)
export const ROOM_SETUP_TIP_ANCHOR_INLINE_CLASS =
  "relative z-30 inline-flex shrink-0 items-center"

export const ROOM_SETUP_TIP_ANCHOR_INLINE_PC_CLASS = ROOM_SETUP_TIP_ANCHOR_INLINE_CLASS

export const ROOM_SETUP_TIP_ANCHOR_MOBILE_CLASS =
  "pointer-events-none absolute z-30 top-[clamp(0.35rem,1.2vh,0.75rem)] left-[clamp(0.35rem,3.5vw,0.85rem)] land:left-[clamp(0.45rem,2.5vw,0.7rem)]"

export const ROOM_SETUP_TIP_BUTTON_CLASS =
  "pointer-events-auto block h-auto w-[clamp(2rem,3.2vw,2.65rem)] select-none transition-transform duration-200 ease-out hover:scale-[1.08] active:scale-[0.95]"

// 제목 옆 인라인 tip (목록 모서리보다 조금 작게, PC·모바일)
export const ROOM_SETUP_TIP_BUTTON_INLINE_CLASS =
  "pointer-events-auto block h-auto w-[clamp(1.62rem,2.55vw,2.1rem)] select-none transition-transform duration-200 ease-out hover:scale-[1.08] active:scale-[0.95]"

export const ROOM_SETUP_TIP_BUTTON_INLINE_PC_CLASS = ROOM_SETUP_TIP_BUTTON_INLINE_CLASS

export const ROOM_SETUP_TIP_BUTTON_IMG_CLASS = "block h-auto w-full"

// 퀘스천마크 줄만큼 설정 목록 첫 줄을 내림 (버튼 top + 높이 + 간격)
export const ROOM_SETUP_TIP_LIST_SHIFT_PC_CLASS =
  "pt-[clamp(2.35rem,3.6vh,3rem)]"

export const ROOM_SETUP_TIP_LIST_SHIFT_MOBILE_CLASS =
  "!pt-[clamp(2.45rem,3.65vh,3.05rem)]"

// PC 호버 시 아이콘 옆에 뜨는 양피지 (전체 화면 모달보다 작게), 8줄이 들게 34rem (1280×720은 72svh로 줄어듦)
export const ROOM_SETUP_TIP_POPOVER_FRAME_CLASS =
  "pointer-events-auto relative aspect-[3/2] w-[min(34rem,55vw,72svh)] select-none"

export const ROOM_SETUP_TIP_POPOVER_FALLBACK_FRAME_CLASS =
  "pointer-events-auto relative w-[min(26rem,42vw)] rounded-lg border border-[#6b4321] bg-gradient-to-b from-[#f3e5bd] via-[#e7d19f] to-[#c9a05f] shadow-[0_16px_48px_rgba(0,0,0,0.45)]"

export const ROOM_SETUP_TIP_PARCHMENT_CONTENT_CLASS =
  "items-stretch justify-start gap-[clamp(0.35rem,1vw,0.65rem)]"

export const ROOM_SETUP_TIP_POPOVER_WRAP_CLASS =
  "pointer-events-auto absolute left-full z-40 top-[clamp(-1.55rem,-2.65vh,-1.05rem)] ml-0 -translate-x-[clamp(1.35rem,2.65vw,1.85rem)]"

export const ROOM_SETUP_TIP_POPOVER_PANEL_CLASS = "pointer-events-auto relative"

// 모바일·PC 공통 본문 자리 (글은 roomSetupTipContent.js 정원별 추천 구성)
export const ROOM_SETUP_TIP_BODY_CLASS = "min-h-[1.5rem] w-full shrink-0"

// PC 호버 팝오버는 InGameParchmentPanelBase 기본 틀을 축소판으로 덮어씀
export const ROOM_SETUP_TIP_POPOVER_PARCHMENT = {
  frameClassName: ROOM_SETUP_TIP_POPOVER_FRAME_CLASS,
  fallbackFrameClassName: ROOM_SETUP_TIP_POPOVER_FALLBACK_FRAME_CLASS,
  contentClassName: ROOM_SETUP_TIP_PARCHMENT_CONTENT_CLASS,
  contentBaseClassName: POPOVER_CONTENT_CLASS,
  fallbackContentBaseClassName: FALLBACK_CONTENT_CLASS,
}

// 모바일 중앙 모달은 일반 양피지 틀 크기
export const ROOM_SETUP_TIP_MODAL_PARCHMENT = {
  frameClassName: FRAME_CLASS,
  fallbackFrameClassName: FALLBACK_FRAME_CLASS,
  contentClassName: ROOM_SETUP_TIP_PARCHMENT_CONTENT_CLASS,
  contentBaseClassName: CONTENT_CLASS,
  fallbackContentBaseClassName: FALLBACK_CONTENT_CLASS,
}