// 대기방 채팅 클로즈업 여닫기 그림 버튼
import { MATCHING_CHAT_ASSETS } from "../constants/matchingChatAssets.js"
import {
  MATCHING_RIGHT_ACTION_BTN_CLASS,
  MATCHING_RIGHT_ACTION_BTN_IMG_CLASS,
} from "../constants/matchingPageControlsLayout.js"
import PublicAsset from "@/shared/ui/PublicAsset.jsx"

export default function MatchingChatToggleButton({ open, onToggle }) {
  return (
    <button
      type="button"
      aria-label="채팅 열기"
      aria-expanded={open}
      data-testid="matching-chat-open"
      onClick={onToggle}
      className={MATCHING_RIGHT_ACTION_BTN_CLASS}
      style={{ outline: "none" }}
    >
      <PublicAsset
        src={MATCHING_CHAT_ASSETS.openButton}
        alt=""
        className={MATCHING_RIGHT_ACTION_BTN_IMG_CLASS}
      />
    </button>
  )
}