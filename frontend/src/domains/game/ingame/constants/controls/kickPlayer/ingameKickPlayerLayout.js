// 추방 창 모양: 투표 창 틀 모양을 빌려 쓰고 덮개·목록 줄 모양 더함
// 추방 창 틀(Shell)·내용(Content)·줄(Row)이 사용
import { CUSTOM_SCROLLBAR_HIDE_NATIVE_CLASS } from "@/shared/constants/customScrollbarStyles.js"

// 틀·닫기 버튼·제목은 투표 창 것을 이름만 바꿔 씀
export {
  getVotePanelStyle as getInGameKickPlayerPanelStyle,
  VOTE_CLOSE_BTN_CLASS as INGAME_KICK_PLAYER_MODAL_CLOSE_BTN_CLASS,
  VOTE_CLOSE_BTN_IMG_CLASS as INGAME_KICK_PLAYER_MODAL_CLOSE_BTN_IMG_CLASS,
  VOTE_FRAME_IMG_CLASS as INGAME_KICK_PLAYER_MODAL_FRAME_IMAGE_CLASS,
  VOTE_PANEL_INNER_CLASS as INGAME_KICK_PLAYER_MODAL_INNER_CLASS,
  INGAME_VOTE_PANEL_INSET as INGAME_KICK_PLAYER_MODAL_INSET,
} from "../../vote/ingameVoteLayout.js"

// 투표 현황 제목과 같으나 친구 초대·추방 틀에 맞게 조금 아래 (친구 초대와 동일)
export const INGAME_KICK_PLAYER_MODAL_TITLE_CLASS =
  "pointer-events-none absolute left-1/2 top-[clamp(2.15rem,5.95cqi,2.7rem)] z-[2] w-[clamp(9rem,36cqi,12rem)] -translate-x-1/2 text-center font-display text-[clamp(1.32rem,4.95cqi,1.72rem)] font-medium leading-none tracking-normal text-[#f5e8c8] antialiased [text-shadow:0_1px_2px_rgba(0,0,0,0.85)]"

// 화면 전체 덮개와 가운데 정렬
export const MODAL_SHELL_CLASS = "fixed inset-0 z-[52]"

export const MODAL_BACKDROP_CLASS =
  "absolute inset-0 cursor-default border-0 bg-black/45 p-0"

export const MODAL_WRAP_CLASS =
  "pointer-events-none absolute inset-0 flex items-center justify-center px-[clamp(0.5rem,2vw,1rem)] py-[clamp(0.75rem,3vh,1.5rem)]"

// 안내 글 두 줄
export const MODAL_SUBTITLE_CLASS =
  "mb-[clamp(0.32rem,0.95cqi,0.48rem)] shrink-0 text-center font-subheading app-text-scaled [--app-text-size:clamp(0.88rem,2.65cqi,1.05rem)] font-bold leading-snug text-white [text-shadow:0_1px_2px_rgba(0,0,0,0.85)]"

export const MODAL_NOTICE_CLASS =
  "mb-[clamp(0.55rem,1.6cqi,0.75rem)] shrink-0 text-center font-subheading app-text-scaled [--app-text-size:clamp(0.82rem,2.45cqi,0.98rem)] font-bold leading-snug text-white/80 [text-shadow:0_1px_2px_rgba(0,0,0,0.85)]"

// 대상 목록 스크롤 (기본 스크롤바 숨김)
export const MODAL_SCROLL_WRAP_CLASS = "relative min-h-0 flex-1"

export const MODAL_SCROLL_CLASS =
  `h-full min-h-0 overflow-y-auto overscroll-contain pr-[clamp(0.35rem,1.2cqi,0.55rem)] ${CUSTOM_SCROLLBAR_HIDE_NATIVE_CLASS}`

// 대상 한 줄·프로필·이름·추방 버튼 (잠기면 흐리게)
export const ROW_CLASS = "relative min-w-0 list-none"

export const ROW_INNER_CLASS =
  "flex min-w-0 items-center gap-[clamp(0.27rem,1.12cqi,0.42rem)] rounded-sm border border-[#3a2818]/70 bg-[#120a06]/45 px-[clamp(0.27rem,1.12cqi,0.42rem)] py-[clamp(0.24rem,0.82cqi,0.36rem)] shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]"

export const PROFILE_WRAP_CLASS =
  "relative size-[clamp(2.78rem,9.75cqi,3.52rem)] shrink-0 select-none"

export const PROFILE_PHOTO_WRAP_CLASS =
  "absolute left-1/2 top-[46%] z-[1] aspect-square w-[67%] -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-full"

export const NAME_CLASS =
  "min-w-0 flex-1 truncate font-subheading text-[clamp(0.87rem,3.08cqi,1.08rem)] font-bold leading-tight text-white"

export const ACTION_BTN_CLASS =
  "interactive-scale group relative block w-[clamp(4.85rem,18.5cqi,6.15rem)] shrink-0 cursor-pointer border-0 bg-transparent p-0 leading-none disabled:cursor-default disabled:opacity-90"

export const ACTION_BTN_IMG_CLASS =
  "block h-auto w-full select-none transition-transform duration-200 ease-out group-hover:scale-[1.03] group-active:scale-[0.97] group-disabled:transform-none"

export const ACTION_BTN_LABEL_CLASS =
  "pointer-events-none absolute inset-0 flex items-center justify-center px-[8%] text-center font-subheading text-[clamp(0.58rem,1.95cqi,0.72rem)] font-bold leading-none text-[#f5f0e6] [text-shadow:0_1px_2px_rgba(0,0,0,0.85)] group-disabled:text-[#ebe2cc]/75"
