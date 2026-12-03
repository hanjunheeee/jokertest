// 매칭 대기 팝업의 버튼·자리·글자 className
// matching 대기 팝업과 notifications 알림 창 레이아웃이 씀
export const BTN_SCALE_WRAP_CLASS =
  "relative block w-full transition-transform duration-200 ease-out group-hover:scale-[1.1] group-active:scale-[0.95]"

export const MATCHING_BTN_IMG_SCALE_CLASS =
  "block h-auto w-full select-none transition-transform duration-200 ease-out group-hover:scale-[1.1] group-active:scale-[0.95]"

export const MATCHING_BTN_FOCUS_CLASS =
  "outline-none rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f5f0e6]"

export const ROOM_CODE_BTN_WRAP_CLASS =
  `group absolute right-[clamp(0%,0.2vw,0.75%)] top-[clamp(0.1rem,0.65vh,0.45rem)] z-[4] block w-[clamp(7.25rem,10.5vw,8.75rem)] cursor-pointer border-0 bg-transparent p-0 leading-none ${MATCHING_BTN_FOCUS_CLASS}`

export const START_GAME_BTN_AREA_CLASS =
  "pointer-events-none absolute inset-x-0 bottom-0 z-[3] flex flex-col items-center justify-end pb-[clamp(4.5rem,10.5%,4.5rem)]"

export const ACTION_BTN_ROW_CLASS =
  "pointer-events-auto mx-auto flex w-full max-w-[min(92%,36rem)] flex-wrap items-center justify-center gap-x-[clamp(0.55rem,1.15vw,0.85rem)] gap-y-[clamp(0.4rem,1vh,0.6rem)]"

// 꺼진 단추는 반투명(방장 단추와 같은 모양) — 게임시작이 꺼져도 겉모습이 그대로라 눌러도 되는 줄 알았음
export const ACTION_BTN_CLASS =
  `group w-[clamp(8.5rem,18vw,11.25rem)] shrink-0 cursor-pointer border-0 bg-transparent p-0 leading-none disabled:cursor-not-allowed disabled:opacity-50 ${MATCHING_BTN_FOCUS_CLASS}`

export const ACTION_BTN_LABEL_CLASS =
  "pointer-events-none absolute inset-0 flex items-center justify-center whitespace-nowrap font-subheading app-text-scaled [--app-text-size:clamp(0.88rem,1.25vw,1.05rem)] font-bold tracking-wide text-[#f5f0e6] [text-shadow:0_1px_2px_rgba(0,0,0,0.85)]"

export const ROOM_CODE_BTN_LABEL_CLASS =
  "pointer-events-none absolute inset-0 flex items-center justify-center whitespace-nowrap font-subheading app-text-scaled [--app-text-size:clamp(0.82rem,1.1vw,0.95rem)] font-bold tracking-tight text-[#f5f0e6] [text-shadow:0_1px_2px_rgba(0,0,0,0.75)]"

export const HOST_ACTION_COL_CLASS =
  "absolute top-[2.5%] left-[2.5%] z-30 flex flex-row flex-nowrap items-center gap-x-[clamp(0.3rem,0.55vw,0.45rem)] sm:top-[3%] sm:left-[3%]"

export const HOST_ACTION_BTN_CLASS =
  `group w-[clamp(6.5rem,10.5vw,7.75rem)] shrink-0 flex-none cursor-pointer border-0 bg-transparent p-0 leading-none disabled:cursor-not-allowed disabled:opacity-50 ${MATCHING_BTN_FOCUS_CLASS}`

export const HOST_ACTION_BTN_LABEL_CLASS =
  "pointer-events-none absolute inset-0 flex items-center justify-center whitespace-nowrap px-[4%] font-subheading app-text-scaled [--app-text-size:clamp(0.72rem,1.05vw,0.88rem)] font-bold leading-none tracking-tight text-[#f5f0e6] [text-shadow:0_1px_2px_rgba(0,0,0,0.85)]"

export const MATCHING_TITLE_CLASS =
  "pointer-events-none absolute left-1/2 top-[5.85%] z-[2] w-[72%] -translate-x-1/2 text-center font-display app-text-scaled [--app-text-size:clamp(2rem,3.15vw,2.75rem)] font-medium leading-none tracking-normal text-[#f5f0e6] antialiased [text-shadow:0_1px_1px_rgba(0,0,0,0.45)]"

export const MATCHING_PROMPT_CLASS =
  "text-center font-subheading app-text-scaled [--app-text-size:clamp(1.38rem,1.92vw,1.58rem)] font-bold leading-snug text-[#1a1008]"

export const SLOTS_GRID_CLASS =
  "mt-[clamp(3.75rem,7.8vh,5.75rem)] flex min-h-[clamp(6.65rem,13.5vh,9.35rem)] shrink-0 flex-col items-center justify-center gap-[clamp(0.34rem,0.72vh,0.56rem)]"

export const SLOTS_ROW_CLASS =
  "flex items-end justify-center gap-[clamp(0.34rem,0.82vw,0.68rem)]"

export const SLOT_CLASS_LARGE =
  "block h-auto w-[clamp(4.95rem,8.65vw,6.85rem)] max-w-full shrink-0 select-none object-contain"

export const SLOT_CLASS_COMPACT =
  "block h-auto w-[clamp(3.95rem,6.65vw,5.35rem)] max-w-full shrink-0 select-none object-contain"

export const SLOT_NOT_READY_OFFSET_CLASS =
  "-translate-y-[clamp(0.38rem,1.9vh,0.68rem)]"

export const SLOT_WRAP_CLASS =
  "flex flex-col items-center"

// 준비/미준비 실루엣 높이 차·미준비 translate가 닉네임 Y를 밀지 않도록 고정 높이(바닥 정렬)
export const SLOT_SILHOUETTE_FRAME_LARGE =
  "flex w-[clamp(4.95rem,8.65vw,6.85rem)] min-h-[clamp(6.45rem,11.5vh,8.55rem)] items-end justify-center"
export const SLOT_SILHOUETTE_FRAME_COMPACT =
  "flex w-[clamp(3.95rem,6.65vw,5.35rem)] min-h-[clamp(5.15rem,9.05vh,6.85rem)] items-end justify-center"

export const SLOT_NICKNAME_TAG_WRAP_CLASS =
  "pointer-events-none relative z-[1] mb-[clamp(0.2rem,0.44vh,0.36rem)] inline-flex w-[clamp(5.25rem,8.85vw,7.65rem)] max-w-full items-center justify-center"

export const SLOT_NICKNAME_TAG_IMG_CLASS =
  "block h-[clamp(1.28rem,2.1vh,1.55rem)] w-full select-none object-fill"

export const SLOT_NICKNAME_TAG_LABEL_CLASS =
  "pointer-events-none absolute inset-0 flex items-center justify-center truncate px-[0.5rem] text-center font-subheading app-text-scaled [--app-text-size:clamp(0.8rem,1.06vw,0.94rem)] font-bold leading-none tracking-tight text-[#f5f0e6] [text-shadow:0_1px_2px_rgba(0,0,0,0.85)]"

export const MATCHING_SEAT_NICKNAME_TAG = Object.freeze({
  wrap: SLOT_NICKNAME_TAG_WRAP_CLASS,
  img: SLOT_NICKNAME_TAG_IMG_CLASS,
  label: SLOT_NICKNAME_TAG_LABEL_CLASS,
})

export const WAITING_MSG_CLASS =
  "mt-[clamp(0.58rem,1.2vh,0.92rem)] shrink-0 text-center font-subheading app-text-scaled [--app-text-size:clamp(1.08rem,1.42vw,1.22rem)] font-bold text-[#1a1008]"

export const PARTY_HEADER_CLASS =
  "absolute top-[2.5%] right-[2.5%] z-20 flex items-center gap-[clamp(0.5rem,0.95vw,0.72rem)] sm:top-[3%] sm:right-[3%]"

export const PARTY_TEXT_CLASS =
  "font-subheading app-text-scaled [--app-text-size:clamp(1.28rem,1.72vw,1.5rem)] font-bold text-[#f5f0e6] [text-shadow:0_1px_3px_rgba(0,0,0,0.85)]"

// 인원 숫자: 어두운 배경 위라 진한 빨강(text-text-main)은 안 보여 밝은 빨강
export const PARTY_COUNT_CLASS =
  "font-display app-text-scaled [--app-text-size:clamp(1.55rem,2.1vw,1.82rem)] font-medium leading-none text-[#ff8f87] tabular-nums antialiased"

export const PARTY_ICON_CLASS =
  "block h-[clamp(1.9rem,2.65vw,2.35rem)] w-auto shrink-0 select-none object-contain opacity-95"

export const MODAL_CLOSE_BTN_CLASS =
  "group absolute right-[clamp(-0.4rem,-1%,-0.15rem)] top-[clamp(0.95rem,4.2%,1.65rem)] z-20 block w-[clamp(3.75rem,7.4vw,5.1rem)] cursor-pointer border-0 bg-transparent p-0 leading-none"

// 가운데 팝업 전체 자리·크기
export const PANEL_WRAP_CLASS =
  "absolute left-1/2 top-[48%] z-20 flex w-[min(58rem,94vw)] -translate-x-1/2 -translate-y-1/2 flex-col items-center origin-center scale-[0.92]"
