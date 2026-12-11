// 대기방 카톡형 채팅 시트 (인게임 폰 세로: 채팅 틀 + 그 아래 입력줄)

export const MATCHING_CHAT_SHEET_WRAP_CLASS =
  "pointer-events-none fixed inset-0 z-[71] flex items-center justify-center px-[max(0.25rem,env(safe-area-inset-left,0px))] py-[max(0.35rem,env(safe-area-inset-top,0px))] pr-[max(0.25rem,env(safe-area-inset-right,0px))] pb-[max(0.35rem,env(safe-area-inset-bottom,0px))]"

// 인게임 채팅방 틀 비율에 맞춘 세로 크기, 가로는 화면을 넓게
export const MATCHING_CHAT_SHEET_STACK_CLASS =
  "pointer-events-auto relative flex w-[min(98vw,28.5rem)] max-w-full flex-col items-stretch"

// 채팅 틀 세로: 인게임 대화 칸에 가깝게 크게 (입력줄은 틀 밖 아래)
export const MATCHING_CHAT_SHEET_FRAME_CLASS =
  "relative flex h-[min(78dvh,38rem)] min-h-[min(70dvh,32rem)] w-full shrink-0 flex-col overflow-visible"

export const MATCHING_CHAT_SHEET_BACKDROP_CLASS =
  "fixed inset-0 z-[70] cursor-default border-0 bg-black/95 p-0"

export const MATCHING_CHAT_SHEET_COMPOSER_WRAP_CLASS = "relative z-[2] mt-0.5 w-full shrink-0 px-0.5"