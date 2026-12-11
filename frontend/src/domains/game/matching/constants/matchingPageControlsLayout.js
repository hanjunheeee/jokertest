// 대기방 오른쪽 아래 버튼 줄 (친구 초대·채팅 열기) — 로비 친구 버튼보다 작게
import { RIGHT_ACTION_BTN_CLASS } from "@/shared/constants/lobbyLayoutStyle.js"

export const MATCHING_RIGHT_ACTIONS_ROW_CLASS =
  "flex items-end justify-end gap-[clamp(0.45rem,0.95vw,0.65rem)]"

export const MATCHING_RIGHT_ACTION_BTN_CLASS =
  `${RIGHT_ACTION_BTN_CLASS} w-[clamp(2.5rem,4vw,3.2rem)]`

export const MATCHING_RIGHT_ACTION_BTN_IMG_CLASS =
  "block h-auto w-full select-none object-contain"