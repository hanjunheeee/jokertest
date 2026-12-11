// 대기방 채팅 시트 여닫기 그림 버튼 (바닥 친구 초대 옆)
import { MATCHING_CHAT_ASSETS } from "@/domains/game/matching/constants/matchingChatAssets.js"
import PublicAsset from "@/shared/ui/PublicAsset.jsx"

export default function MatchingChatToggleButton({ open, onToggle }) {
  return (
    <button
      type="button"
      aria-label="채팅 열기"
      aria-expanded={open}
      data-testid="matching-chat-open"
      onClick={onToggle}
      className="interactive-scale flex h-12 w-14 shrink-0 items-center justify-center md:h-[3.85rem] md:w-[4.6rem]"
      style={{ outline: "none" }}
    >
      <PublicAsset
        src={MATCHING_CHAT_ASSETS.mobileOpenButton}
        alt=""
        className="block h-auto w-full select-none"
      />
    </button>
  )
}