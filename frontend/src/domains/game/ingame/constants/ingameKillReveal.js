// 사망 공개 상수 (기본 이름·건너뛰기·연출 모양)
// 낮 시작 연출 암살 영상(PC InGameNightSuccessKillVideo·모바일 KillVideo)이 씀

export const KILL_REVEAL_LAYOUT_REV = "2026-03-19-stacked-detect"

export const UNKNOWN_NICKNAME = "한 플레이어"

export const INGAME_KILL_REVEAL_SKIP_LABEL = "건너뛰기"

export const INGAME_KILL_REVEAL_RETRY_SURFACE_ATTR = "data-ingame-kill-reveal-retry"

export const INGAME_KILL_REVEAL_FALLBACK_TIMEOUT_MS = 12000

export const REVEAL_BACKDROP_CLASS =
  "fixed inset-0 z-[70] bg-black/94"

// 무대 전체 (가운데 정렬) — 영상·글·건너뛰기
export const KILL_REVEAL_STAGE_CLASS =
  "fixed inset-0 z-[71] flex flex-col items-center justify-center gap-3 px-[clamp(0.5rem,2vw,1rem)] py-[clamp(0.5rem,2vh,1.25rem)] safe-pt safe-pb safe-px"

// 캔버스+하단 글 (캔버스 실제 픽셀 박스에 붙음)
export const KILL_REVEAL_CANVAS_WRAP_CLASS = "relative inline-block leading-none"

// intrinsic(캔버스 width/height 속성) 비율 유지 + max만 제한 (w 고정 시 360p 띠처럼 늘어남)
export const KILL_REVEAL_VIDEO_INNER_CLASS =
  "block h-auto w-auto max-h-[min(68svh,80vw)] max-w-[min(48rem,92vw)] object-contain"

export const VIDEO_CLASS = KILL_REVEAL_VIDEO_INNER_CLASS

export const KILL_REVEAL_MESSAGE_OVERLAY_CLASS =
  "pointer-events-none absolute inset-x-0 bottom-0 z-[3] box-border flex w-full justify-center bg-gradient-to-t from-black/90 via-black/45 to-transparent px-2 pb-[clamp(0.45rem,2.2vh,0.85rem)] pt-[clamp(1.75rem,8vh,3rem)]"

export const MSG_CLASS =
  "mx-auto w-full max-w-full text-balance text-center font-subheading text-[clamp(0.95rem,3.8vw,1.45rem)] font-bold leading-snug tracking-normal text-[#f8ead2] [text-shadow:0_2px_10px_rgba(0,0,0,0.9)]"

export const REVEAL_SKIP_BTN_CLASS =
  "pointer-events-auto relative z-10 min-h-9 rounded border border-[#d8b982] bg-[#2b1c15] px-5 py-1.5 text-sm font-semibold tracking-wide text-[#f8ead2] shadow-[0_4px_16px_rgba(0,0,0,0.55)] transition hover:border-[#f3d28d] hover:bg-[#53321f] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#f3d28d]"

export const KILL_REVEAL_RETRY_SURFACE_CLASS =
  "pointer-events-auto absolute inset-0 z-[72] cursor-pointer"

/** @deprecated aspect 슬롯·JS 레이아웃 실험 — 사용 안 함 */
export const KILL_REVEAL_FRAME_CLASS = KILL_REVEAL_STAGE_CLASS

/** @deprecated */
export const KILL_REVEAL_VIDEO_SLOT_CLASS = ""

/** @deprecated */
export const KILL_REVEAL_CANVAS_CENTER_CLASS = ""

/** @deprecated */
export const KILL_REVEAL_CANVAS_WRAP_ATTR = "data-kill-reveal-canvas-wrap"

/** @deprecated */
export const KILL_REVEAL_VIDEO_WRAP_CLASS = KILL_REVEAL_CANVAS_WRAP_CLASS

/** @deprecated */
export const REVEAL_PANEL_WRAP_CLASS = KILL_REVEAL_STAGE_CLASS