// 방 목록 안내 창: 추방 등으로 로비로 보낸 뒤 알림 (양피지 확인 창)
// MultiplayEntryPage가 씀, 모바일은 MatchingLobbyNoticeSheet가 같은 글·모양으로 Sheet에 띄움
import { useRef } from "react"
import InGameParchmentModalBase from "@/domains/game/ingame/components/parchment/InGameParchmentModalBase.js"
import { PARCHMENT_CONFIRM_LABEL } from "@/domains/game/ingame/constants/parchment/ingameParchmentConfirmButton.js"
import { BLOCKED_MSG_CLASS, BLOCKED_TITLE_CLASS } from "../constants/gameStartMessages.js"
import { ROOM_KICKED_NOTICE_TITLE } from "../constants/roomMessages.js"

export default function MatchingLobbyNoticeModal({ message, onClose }) {
  const confirmButtonRef = useRef(null)

  if (!message) return null

  return (
    <InGameParchmentModalBase
      variantKey="gameStartBlocked"
      onDismiss={onClose}
      confirmLabel={PARCHMENT_CONFIRM_LABEL}
      confirmButtonRef={confirmButtonRef}
      focusKey={message}
      wrapperProps={{ "data-matching-lobby-notice": "", "data-testid": "matching-lobby-notice" }}
    >
      <h2 className={BLOCKED_TITLE_CLASS}>{ROOM_KICKED_NOTICE_TITLE}</h2>
      <p role="alert" className={BLOCKED_MSG_CLASS}>
        {message}
      </p>
    </InGameParchmentModalBase>
  )
}