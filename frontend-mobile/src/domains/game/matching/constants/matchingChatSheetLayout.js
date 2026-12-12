// 대기방 카톡형 채팅 시트 (인게임 폰 세로: 채팅 틀 + 그 아래 입력줄)
// 키보드는 시트 자리 하나로만 비킴 (인게임 크게 보기와 같음): keyboard: 변형은 키보드가 올라온 동안만 걸림
import { KEYBOARD_FIT_CLASS } from "@m/shared/hooks/useKeyboardMark.js"

// 키보드가 올라오면 시트 자리를 키보드 위 보이는 칸으로 줄임
export const MATCHING_CHAT_SHEET_WRAP_CLASS =
  `pointer-events-none fixed inset-0 z-[71] flex items-center justify-center px-[max(0.25rem,env(safe-area-inset-left,0px))] py-[max(0.35rem,env(safe-area-inset-top,0px))] pr-[max(0.25rem,env(safe-area-inset-right,0px))] pb-[max(0.35rem,env(safe-area-inset-bottom,0px))] ${KEYBOARD_FIT_CLASS}`

// 인게임 채팅방 틀 비율에 맞춘 세로 크기, 가로는 화면을 넓게 (키보드 동안은 줄어든 자리 안으로)
export const MATCHING_CHAT_SHEET_STACK_CLASS =
  "pointer-events-auto relative flex w-[min(98vw,28.5rem)] max-w-full flex-col items-stretch keyboard:max-h-full"

// 채팅 틀 세로: 인게임 대화 칸에 가깝게 크게 (입력줄은 틀 밖 아래)
// 키보드 동안은 남는 자리만큼 줄어듦, 높이를 다시 적는 까닭: 최소 높이를 풀면 틀 기본 h-full(TALK_CHAT_FRAME_ROOT_CLASS)이 걸려 0으로 접힘
export const MATCHING_CHAT_SHEET_FRAME_CLASS =
  "relative flex h-[min(78dvh,38rem)] min-h-[min(70dvh,32rem)] w-full shrink-0 flex-col overflow-visible keyboard:h-[min(78dvh,38rem)] keyboard:min-h-0 keyboard:shrink"

export const MATCHING_CHAT_SHEET_BACKDROP_CLASS =
  "fixed inset-0 z-[70] cursor-default border-0 bg-black/95 p-0"

export const MATCHING_CHAT_SHEET_COMPOSER_WRAP_CLASS = "relative z-[2] mt-0.5 w-full shrink-0 px-0.5"