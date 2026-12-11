// 사망 공개 상수 (기본 이름·건너뛰기·다시 재생 표시·연출 모양)
// 낮 시작 연출의 암살 영상(useNightSuccessKillVideo·PC InGameNightSuccessKillVideo·모바일 KillVideo)이 씀
import {
  VIDEO_WRAP_CLASS as TRIBUNAL_EXPULSION_VIDEO_WRAP_CLASS,
} from "./ingameTribunalExpulsionPresentation.js"

// 여러계정 빌드본 반영 확인용 (devtools → data-ingame-night-success-kill)
export const KILL_REVEAL_LAYOUT_REV = "2026-12-09-slot80"

// 기본 이름·건너뛰기 글·다시 재생 표시 속성
export const UNKNOWN_NICKNAME = "한 플레이어"

export const INGAME_KILL_REVEAL_SKIP_LABEL = "건너뛰기"

export const INGAME_KILL_REVEAL_RETRY_SURFACE_ATTR = "data-ingame-kill-reveal-retry"

// 영상이 안 끝날 때 넘어가는 시간
export const INGAME_KILL_REVEAL_FALLBACK_TIMEOUT_MS = 12000

// 사망 연출 덮개·영상·캔버스·글·건너뛰기 버튼 모양
export const REVEAL_BACKDROP_CLASS =
  "fixed inset-0 z-[70] bg-black/92"

// 추방 연출(ingameTribunalExpulsionPresentation)과 같은 중앙 무대 — 글은 아래 겹침
export const KILL_REVEAL_STAGE_CLASS =
  "fixed inset-0 z-[71] flex items-center justify-center px-4"

/** @deprecated 글 아래 여백 쓰던 옛 레이아웃 */
export const REVEAL_PANEL_WRAP_CLASS = KILL_REVEAL_STAGE_CLASS

// 80% 상자 (추방 VIDEO_WRAP와 동일) — 안쪽 px는 layoutKillRevealCanvasInSlot이 계산
export const KILL_REVEAL_VIDEO_WRAP_CLASS = TRIBUNAL_EXPULSION_VIDEO_WRAP_CLASS

export const KILL_REVEAL_VIDEO_INNER_CLASS =
  "block max-h-full max-w-full flex-none object-contain rounded border border-[#6b4321]/60 bg-black shadow-[0_20px_60px_rgba(0,0,0,0.6)]"

export const VIDEO_CLASS = KILL_REVEAL_VIDEO_INNER_CLASS

export const MSG_CLASS =
  "max-w-[min(42rem,80%)] text-center font-subheading text-[clamp(1rem,3vw,1.6rem)] font-bold tracking-wide text-[#f8ead2]"

// 영상 아래 글은 무대 하단에 겹침 (flex gap으로 영상을 줄이지 않음)
export const KILL_REVEAL_MESSAGE_OVERLAY_CLASS =
  "pointer-events-none absolute inset-x-0 bottom-[clamp(1rem,4vh,2rem)] z-[2] flex justify-center px-4"

export const REVEAL_SKIP_BTN_CLASS =
  "min-h-9 rounded border border-[#d8b982] bg-[#2b1c15] px-5 py-1.5 text-sm font-semibold tracking-wide text-[#f8ead2] transition hover:border-[#f3d28d] hover:bg-[#53321f]"
