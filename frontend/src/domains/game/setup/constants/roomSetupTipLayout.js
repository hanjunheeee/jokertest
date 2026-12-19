// 방 설정·방 만들기 tip(퀘스천마크) 버튼·최대플레이어 팁 프레임 팝업 모양
// RoomSetupTip* 컴포넌트와 모바일 시트가 씀

export const ROOM_SETUP_TIP_FRAME_SRC = "/frame/최대플레이어 팁 팝업 프레임.png"

// 하단 줄임말 풀이 명패 (메인 프레임과 별도 리소스)
export const ROOM_SETUP_TIP_LEGEND_FRAME_SRC = "/frame/탑레벨 프레임_1_.webp"

export const ROOM_SETUP_TIP_BUTTON_SRC = "/button/퀘스천마크 버튼.png"

export const ROOM_SETUP_TIP_TRIGGER_LABEL = "방 설정 도움말"

// 프레임 원본 781×525
const TIP_FRAME_ASPECT_CLASS = "aspect-[781/525]"

export const ROOM_SETUP_TIP_FRAME_IMG_CLASS =
  "pointer-events-none absolute inset-0 h-full w-full select-none object-contain"

// 모바일 시트: 컨테이너에 맞게 프레임 그림 채움 (% 좌표와 보이는 틀이 같아짐)
export const ROOM_SETUP_TIP_FRAME_IMG_MOBILE_CLASS =
  "pointer-events-none absolute inset-0 h-full w-full select-none object-fill"

// PC 호버 팝업 — [container-type]으로 팝업 폭에 맞춰 글자(cqi) 키움
export const ROOM_SETUP_TIP_POPOVER_FRAME_CLASS =
  `pointer-events-auto relative overflow-hidden ${TIP_FRAME_ASPECT_CLASS} w-[min(40rem,58vw)] select-none [container-type:inline-size]`

// 모바일·PC 확인 창 (PC에서 modal 레이아웃 쓸 때)
export const ROOM_SETUP_TIP_MODAL_FRAME_CLASS =
  `pointer-events-auto relative overflow-hidden ${TIP_FRAME_ASPECT_CLASS} w-[min(27.5rem,94vw,82svh)] select-none [container-type:inline-size] md:w-[min(34.5rem,90vw,82svh)]`

// 모바일 tip 시트 — 가로·세로 모두 크게 (본문·탑레벨이 틀 안에 들어가도록)
const TIP_FRAME_ASPECT_MOBILE_MODAL_CLASS = "aspect-[781/695]"

export const ROOM_SETUP_TIP_MODAL_FRAME_MOBILE_CLASS =
  `pointer-events-auto relative overflow-hidden ${TIP_FRAME_ASPECT_MOBILE_MODAL_CLASS} w-[min(34rem,calc(100vw-1.5rem),92vw)] select-none [container-type:inline-size] land:w-[min(32rem,calc(100vw-2rem),88vw)]`

export const ROOM_SETUP_TIP_MODAL_WRAP_MOBILE_CLASS =
  "pointer-events-none fixed inset-0 z-[91] flex items-center justify-center overflow-y-auto overscroll-contain px-2 py-3 safe-px safe-pt safe-pb"

export const ROOM_SETUP_TIP_MODAL_SHELL_CLASS = "relative w-fit max-w-full shrink-0"

export const ROOM_SETUP_TIP_MODAL_CLOSE_BTN_CLASS =
  "pointer-events-auto absolute right-[2.2%] top-[5.8%] z-20 flex h-12 w-12 translate-x-[0.28rem] cursor-pointer items-center justify-center border-0 bg-transparent p-0 active:scale-95 land:right-[1.8%] land:top-[4.9%] land:translate-x-[0.22rem]"

export const ROOM_SETUP_TIP_MODAL_CLOSE_BTN_IMG_CLASS =
  "block h-10 w-10 select-none object-contain land:h-11 land:w-11"

export const ROOM_SETUP_TIP_FALLBACK_FRAME_CLASS =
  "pointer-events-auto relative w-[min(26rem,92vw)] rounded-lg border border-[#6b4321] bg-gradient-to-b from-[#f3e5bd] via-[#e7d19f] to-[#c9a05f] shadow-[0_16px_48px_rgba(0,0,0,0.45)] p-6 text-center text-[#3a1a0c]"

// 본문(대제목·목록) — overflow로 글자 밑이 잘리지 않게 visible, 탑레벨(z-0)보다 위(z-3)
export const ROOM_SETUP_TIP_MAIN_POPOVER_CLASS =
  "absolute inset-x-[11%] top-[19.2%] bottom-[26%] z-[3] flex flex-col items-center justify-start overflow-visible pt-0"

export const ROOM_SETUP_TIP_MAIN_MODAL_CLASS =
  "absolute inset-x-[10%] top-[20.5%] bottom-[23%] z-[3] flex flex-col items-center justify-start overflow-visible pt-[clamp(0.5rem,1.55cqi,0.8rem)]"

export const ROOM_SETUP_TIP_LIST_WRAP_CLASS = "w-full max-w-[94%] overflow-visible"


// PC: cqi = 팝업 너비 기준 (화면 vw만 키우면 글만 안 커지는 문제 방지)
export const ROOM_SETUP_TIP_HEADING_POPOVER_CLASS =
  "relative top-[-0.45rem] w-full shrink-0 text-center font-display text-[clamp(1.3rem,5.95cqi,1.65rem)] font-extrabold leading-tight tracking-normal text-[#2a1208]"

export const ROOM_SETUP_TIP_LIST_POPOVER_CLASS =
  "mt-[clamp(0.28rem,1.2cqi,0.45rem)] w-full list-none space-y-[clamp(0.1rem,0.65cqi,0.22rem)] overflow-visible pb-[0.2em]"

export const ROOM_SETUP_TIP_LINE_POPOVER_CLASS =
  "flex items-baseline justify-center gap-[clamp(0.52rem,2.1cqi,0.92rem)] py-[0.08em] font-subheading text-[clamp(0.9rem,3.75cqi,1.06rem)] font-bold leading-normal text-[#2a1208]"

export const ROOM_SETUP_TIP_LEGEND_TEXT_POPOVER_CLASS =
  "pointer-events-none absolute inset-0 flex items-center justify-center px-[5%] text-center font-subheading text-[clamp(0.68rem,2.55cqi,0.92rem)] font-bold leading-none whitespace-nowrap text-[#f5f0e6] antialiased [text-shadow:0_1px_2px_rgba(0,0,0,0.85)]"

// 모바일 시트 (팝업 폭 기준 cqi)
export const ROOM_SETUP_TIP_HEADING_MODAL_CLASS =
  "relative top-[-0.55rem] w-full shrink-0 text-center font-display text-[clamp(1.24rem,5.6cqi,1.56rem)] font-extrabold leading-tight tracking-normal text-[#2a1208]"

export const ROOM_SETUP_TIP_LIST_MODAL_CLASS =
  "mt-[clamp(0.18rem,0.95cqi,0.36rem)] w-full list-none space-y-[clamp(0.04rem,0.48cqi,0.14rem)] overflow-visible pb-[0.22em]"

export const ROOM_SETUP_TIP_LINE_MODAL_CLASS =
  "flex items-baseline justify-center gap-[clamp(0.45rem,1.85cqi,0.82rem)] py-[0.08em] font-subheading text-[clamp(0.84rem,3.55cqi,1rem)] font-bold leading-normal text-[#2a1208]"

export const ROOM_SETUP_TIP_LEGEND_TEXT_MODAL_CLASS =
  "pointer-events-none absolute inset-0 flex items-center justify-center px-[3.5%] text-center font-subheading text-[clamp(0.74rem,2.85cqi,0.98rem)] font-bold leading-none whitespace-nowrap text-[#f5f0e6] antialiased [text-shadow:0_1px_2px_rgba(0,0,0,0.85)]"

export const ROOM_SETUP_TIP_LINE_COUNT_CLASS = "w-[3.15em] shrink-0 text-right tabular-nums"

export const ROOM_SETUP_TIP_LINE_ROLES_CLASS = "min-w-0 flex-1 text-left"

// 하단 탑레벨 프레임 명패 + 그 위 풀이 글
export const ROOM_SETUP_TIP_LEGEND_PLATE_POPOVER_CLASS =
  "pointer-events-none absolute inset-x-[4%] bottom-[8%] z-[0] flex justify-center"

export const ROOM_SETUP_TIP_LEGEND_PLATE_MODAL_CLASS =
  "pointer-events-none absolute inset-x-[4%] bottom-[7%] z-[0] flex justify-center"

export const ROOM_SETUP_TIP_LEGEND_PLATE_INNER_CLASS = "relative w-full max-w-[min(96%,28rem)]"

export const ROOM_SETUP_TIP_LEGEND_FRAME_IMG_CLASS =
  "block h-auto w-full select-none object-contain object-center"

export const ROOM_SETUP_TIP_ANCHOR_PC_CLASS =
  "pointer-events-none absolute z-30 top-[clamp(0.35rem,1.2vh,0.75rem)] left-[clamp(0.15rem,0.65vw,0.45rem)]"

export const ROOM_SETUP_TIP_ANCHOR_INLINE_CLASS =
  "relative z-30 inline-flex shrink-0 items-center"

export const ROOM_SETUP_TIP_ANCHOR_INLINE_PC_CLASS = ROOM_SETUP_TIP_ANCHOR_INLINE_CLASS

export const ROOM_SETUP_TIP_ANCHOR_MOBILE_CLASS =
  "pointer-events-none absolute z-30 top-[clamp(0.35rem,1.2vh,0.75rem)] left-[clamp(0.35rem,3.5vw,0.85rem)] land:left-[clamp(0.45rem,2.5vw,0.7rem)]"

export const ROOM_SETUP_TIP_BUTTON_CLASS =
  "pointer-events-auto block h-auto w-[clamp(2rem,3.2vw,2.65rem)] select-none transition-transform duration-200 ease-out hover:scale-[1.08] active:scale-[0.95]"

export const ROOM_SETUP_TIP_BUTTON_INLINE_CLASS =
  "pointer-events-auto block h-auto w-[clamp(1.62rem,2.55vw,2.1rem)] select-none transition-transform duration-200 ease-out hover:scale-[1.08] active:scale-[0.95]"

export const ROOM_SETUP_TIP_BUTTON_INLINE_PC_CLASS = ROOM_SETUP_TIP_BUTTON_INLINE_CLASS

export const ROOM_SETUP_TIP_BUTTON_IMG_CLASS = "block h-auto w-full"

export const ROOM_SETUP_TIP_LIST_SHIFT_PC_CLASS =
  "pt-[clamp(2.35rem,3.6vh,3rem)]"

export const ROOM_SETUP_TIP_LIST_SHIFT_MOBILE_CLASS =
  "!pt-[clamp(2.45rem,3.65vh,3.05rem)]"

export const ROOM_SETUP_TIP_POPOVER_WRAP_CLASS =
  "pointer-events-auto absolute left-full z-40 top-[clamp(-1.55rem,-2.65vh,-1.05rem)] ml-[clamp(0.38rem,0.85vw,0.62rem)] -translate-x-[clamp(0.82rem,1.75vw,1.22rem)]"

export const ROOM_SETUP_TIP_POPOVER_PANEL_CLASS = "pointer-events-auto relative"

export const ROOM_SETUP_TIP_MODAL_STACK_CLASS =
  "flex w-full flex-col items-center gap-[clamp(0.35rem,1.2vh,0.65rem)]"