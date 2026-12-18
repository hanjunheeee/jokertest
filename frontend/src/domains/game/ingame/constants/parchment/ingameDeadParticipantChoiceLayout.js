// 사망·나가기 안내 양피지 창 글·틀·단추 줄 모양
import { CUSTOM_SCROLLBAR_HIDE_NATIVE_CLASS } from "../../../../../shared/constants/customScrollbarStyles.js"

// 데스크톱·얇은 img 양피지 (인게임 판 cqw 기준 — vw만 쓰면 화면 전체 폭이라 판 안에서는 잘 안 커 보임)
export const DEAD_CHOICE_PARCHMENT_FRAME_CLASS =
  "pointer-events-auto relative aspect-[3/2] w-[min(44rem,94cqw,calc(132svh))] select-none [container-type:inline-size]"

export const DEAD_CHOICE_PARCHMENT_FALLBACK_FRAME_CLASS =
  "pointer-events-auto relative w-[min(44rem,94cqw)] max-h-[96svh] rounded-lg border border-[#6b4321] bg-gradient-to-b from-[#f3e5bd] via-[#e7d19f] to-[#c9a05f] shadow-[0_20px_60px_rgba(0,0,0,0.55)]"

// 모바일 body 포털: 9-slice ParchmentFrame (기본 24rem·--pk:0.2보다 크게)
export const DEAD_CHOICE_PARCHMENT_MOBILE_FRAME_CLASS =
  "w-[min(calc(100vw-1.25rem),32.5rem)] [--pk:0.25] land:w-[min(74vw,34rem)] land:[--pk:0.22] [container-type:inline-size]"

export const DEAD_CHOICE_PARCHMENT_MOBILE_CONTENT_CLASS =
  "gap-[clamp(0.4rem,0.85rem,0.7rem)] max-h-[min(76svh,38rem)]"

export const DEAD_CHOICE_PARCHMENT_CONTENT_CLASS =
  `absolute inset-0 flex min-h-0 flex-col items-center justify-center gap-[clamp(0.35rem,1.8cqi,0.65rem)] overflow-y-auto overscroll-contain px-[18%] py-[19%] text-center text-[#3a1a0c] ${CUSTOM_SCROLLBAR_HIDE_NATIVE_CLASS}`

export const DEAD_CHOICE_PARCHMENT_FALLBACK_CONTENT_CLASS =
  `flex max-h-[80svh] flex-col items-center justify-center gap-3 overflow-y-auto overscroll-contain px-7 py-8 text-center text-[#3a1a0c] ${CUSTOM_SCROLLBAR_HIDE_NATIVE_CLASS}`

export const DEAD_CHOICE_TITLE_CLASS =
  "px-1 font-subheading app-text-scaled [--app-text-size:clamp(1rem,4.6cqi,1.28rem)] font-bold leading-snug text-[#3a1a0c]"

export const DEAD_CHOICE_BODY_CLASS =
  "px-1 font-subheading app-text-scaled [--app-text-size:clamp(0.72rem,3.1cqi,0.84rem)] font-semibold leading-relaxed text-[#3a1a0c]/90"

// 안내 글색: 같은 갈색 계열에서 밝기만 낮춤 (#8b4513 → #5a2d0c, 양피지 위 대비 2.85 → 4.64)
export const DEAD_CHOICE_NOTICE_CLASS =
  "px-1 font-subheading app-text-scaled [--app-text-size:clamp(0.72rem,3.1cqi,0.84rem)] font-semibold leading-relaxed text-[#5a2d0c]"

export const DEAD_CHOICE_BUTTON_ROW_CLASS =
  "mt-auto flex w-full flex-col items-center justify-center gap-[clamp(0.35rem,1.6cqi,0.55rem)] pt-[clamp(0.2rem,1cqi,0.45rem)] sm:flex-row sm:flex-wrap sm:items-center sm:justify-center"

const DEAD_CHOICE_BTN_BASE =
  "interactive-scale relative mx-auto block w-[clamp(7.5rem,32cqi,10.75rem)] max-w-full cursor-pointer border-0 bg-transparent p-0 leading-none sm:w-[clamp(7.75rem,22vw,10.75rem)]"

export const DEAD_CHOICE_ACTION_BTN_CLASS =
  `${DEAD_CHOICE_BTN_BASE} shrink-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6b4321]`

// 글자 세로 자리: 위아래 여백 없이 단추 한가운데 (아래 여백 pb-[7%]가 글을 위로 약 4px 밀어 올리던 것 뺌, 단추 그림 면 가운데 = 단추 가운데)
export const DEAD_CHOICE_BUTTON_LABEL_CLASS =
  "pointer-events-none absolute inset-0 flex items-center justify-center whitespace-nowrap px-[6%] py-0 text-center font-subheading text-[clamp(0.78rem,3.5cqi,0.88rem)] font-bold leading-none text-white [text-shadow:0_1px_2px_rgba(0,0,0,0.75)]"