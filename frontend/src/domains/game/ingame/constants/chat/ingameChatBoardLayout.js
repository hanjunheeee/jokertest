// 판 위 채팅 창 모양: 패널 폭·기울기·목록(타이머 켰을 때 포함)/입력/상태 줄 자리
// 채팅 틀(InGameChatShell)과 채팅 레이아웃 상수가 사용
import {
  CONTENT_SHIFT_LEFT_FRAME,
  mapFrameInsetToLayoutBox,
} from "./ingameChatFrameLayout.js"
import { EMBEDDED_TIMER_LIST_OFFSET_FRAME } from "./ingameChatTimerLayout.js"

// 명패 없는 틀(인게임-채팅창프레임2) 기준 목록·입력·상태 줄 자리 (% 값)
const MSG_LIST_INSET_FRAME = {
  top: 8,
  left: 3 + CONTENT_SHIFT_LEFT_FRAME,
  right: 5,
  height: 68,
}

const TEXT_FIELD_INSET_FRAME = {
  bottom: 7,
  left: 4,
  right: 5,
  height: 11,
}

// 명패·시계가 포함된 리메이크 틀 기준 목록·입력 자리 (% 값)
const UNIFIED_MSG_LIST_INSET_FRAME = {
  top: 17.2,
  left: 4 + CONTENT_SHIFT_LEFT_FRAME,
  right: 6,
  height: 66.5,
}

const UNIFIED_TEXT_FIELD_INSET_FRAME = {
  bottom: 2.2,
  left: 3.2,
  right: 6.2,
  height: 11.5,
}

const STATUS_LINE_INSET_FRAME = {
  bottom: 18,
  left: 4,
  right: 5,
  height: 6,
}

// 패널 폭 기준값과 배율
const PANEL_WIDTH_BASE = {
  minRem: 19,
  midCqw: 40,
  maxRem: 30,
}

// 1.08이면 이름판·채팅창 간격 때문에 top을 50.1%밖에 못 올림 → 1.03으로 더 위로 올릴 여유
const PANEL_SIZE_SCALE = 1.03

// 배율 곱한 값 (소수 셋째 자리까지)
function scaleChatPanelWidth(value, scale = PANEL_SIZE_SCALE) {
  return Math.round(value * scale * 1000) / 1000
}

// 패널 폭 (화면 폭 따라 늘지만 최소·최대 rem 안에서)
function getPanelWidthStyle(
  scale = PANEL_SIZE_SCALE,
) {
  return {
    width: `clamp(${scaleChatPanelWidth(PANEL_WIDTH_BASE.minRem, scale)}rem, ${scaleChatPanelWidth(PANEL_WIDTH_BASE.midCqw, scale)}cqw, ${scaleChatPanelWidth(PANEL_WIDTH_BASE.maxRem, scale)}rem)`,
  }
}

// 판 가운데 자리와 뒤로 눕힌 기울기 값
// 가운데 높이 49.15% (scale 1.03·A02 gap 시험 한도). scale 1.08·50.1%는 화면상 거의 안 움직임
export const PANEL_POSITION_CLASS =
  "absolute left-1/2 top-[49.15%] z-20 overflow-visible [container-type:inline-size]"

const PANEL_PERSPECTIVE = {
  rotateX: 20,
  perspective: 1100,
}

// 패널 폭 + 가운데 맞춤 + 뒤로 눕힌 기울기
export function getPanelStyle(
  scale = PANEL_SIZE_SCALE,
  {
    rotateX = PANEL_PERSPECTIVE.rotateX,
    perspective = PANEL_PERSPECTIVE.perspective,
  } = PANEL_PERSPECTIVE,
) {
  return {
    ...getPanelWidthStyle(scale),
    transform: `translate(-50%, -50%) perspective(${perspective}px) rotateX(${rotateX}deg)`,
    transformOrigin: "center center",
  }
}

// 틀 기준 자리를 화면 자리로 바꾼 값
export const INGAME_CHAT_MESSAGE_LIST_INSET = mapFrameInsetToLayoutBox(
  MSG_LIST_INSET_FRAME,
)

// 채팅 틀 안 타이머 켰을 때 목록·입력 자리 (리메이크 틀 기준)
const MSG_LIST_INSET_FRAME_WITH_TIMER = {
  top: UNIFIED_MSG_LIST_INSET_FRAME.top + EMBEDDED_TIMER_LIST_OFFSET_FRAME,
  left: UNIFIED_MSG_LIST_INSET_FRAME.left,
  right: UNIFIED_MSG_LIST_INSET_FRAME.right,
  height: UNIFIED_MSG_LIST_INSET_FRAME.height - EMBEDDED_TIMER_LIST_OFFSET_FRAME,
}

export const MSG_LIST_INSET_WITH_TIMER = mapFrameInsetToLayoutBox(
  MSG_LIST_INSET_FRAME_WITH_TIMER,
)

export const INGAME_CHAT_TEXT_FIELD_INSET = mapFrameInsetToLayoutBox(
  TEXT_FIELD_INSET_FRAME,
)

export const INGAME_CHAT_TEXT_FIELD_INSET_WITH_TIMER = mapFrameInsetToLayoutBox(
  UNIFIED_TEXT_FIELD_INSET_FRAME,
)

export const INGAME_CHAT_STATUS_LINE_INSET = mapFrameInsetToLayoutBox(
  STATUS_LINE_INSET_FRAME,
)
