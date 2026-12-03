// 추방 등 로비 안내: 덮개 + 양피지 창 (데스크톱 MatchingLobbyNoticeModal과 같은 글)
// MultiplayEntryPage가 씀
import { useEffect, useRef } from "react"
import { BLOCKED_MSG_CLASS, BLOCKED_TITLE_CLASS } from "@/domains/game/matching/constants/gameStartMessages.js"
import { ROOM_KICKED_NOTICE_TITLE } from "@/domains/game/matching/constants/roomMessages.js"
import { getInGameParchmentModalVariant } from "@/domains/game/ingame/constants/parchment/ingameParchmentModalVariants.js"
import ConfirmButton from "@m/shared/ui/modal/parchment/ConfirmButton.jsx"
import ParchmentFrame from "@m/shared/ui/modal/parchment/ParchmentFrame.jsx"
import SheetPortal from "@m/shared/ui/sheet/SheetPortal.jsx"

const VARIANT = getInGameParchmentModalVariant("gameStartBlocked")
const toFixed = (className) => className.replace(/^absolute /, "fixed ")

export default function MatchingLobbyNoticeSheet({ message, onClose }) {
  const open = Boolean(message)
  const confirmRef = useRef(null)

  useEffect(() => {
    if (open) confirmRef.current?.focus({ preventScroll: true })
  }, [open, message])

  return (
    <SheetPortal open={open} onClose={onClose}>
      <div key="matching-lobby-notice" data-matching-lobby-notice="" data-testid="matching-lobby-notice">
        <button
          type="button"
          aria-label={VARIANT.backdropLabel}
          className={toFixed(VARIANT.backdropClass)}
          data-sfx-kind="ui-cancel"
          onClick={onClose}
        />
        <div className={toFixed(VARIANT.wrapClass)}>
          <div role="dialog" aria-modal="true" aria-label={VARIANT.dialogLabel} className={VARIANT.panelClass}>
            <ParchmentFrame>
              <h2 className={BLOCKED_TITLE_CLASS}>{ROOM_KICKED_NOTICE_TITLE}</h2>
              <p role="alert" className={BLOCKED_MSG_CLASS}>{message}</p>
              <ConfirmButton ref={confirmRef} onClick={onClose} raised />
            </ParchmentFrame>
          </div>
        </div>
      </div>
    </SheetPortal>
  )
}