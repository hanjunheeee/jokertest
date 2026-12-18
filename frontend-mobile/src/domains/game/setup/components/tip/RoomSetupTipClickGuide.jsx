// 모바일 방 설정·방 만들기: 목록 우측 상단 퀘스천마크, 누르면 화면 가운데 양피지 tip
import { useEffect, useRef, useState } from "react"
import { getInGameParchmentModalVariant } from "@/domains/game/ingame/constants/parchment/ingameParchmentModalVariants.js"
import { PARCHMENT_CONFIRM_LABEL } from "@/domains/game/ingame/constants/parchment/ingameParchmentConfirmButton.js"
import RoomSetupTipTitle from "@/domains/game/setup/components/tip/RoomSetupTipTitle.jsx"
import {
  ROOM_SETUP_TIP_HEADING,
  ROOM_SETUP_TIP_LEGEND,
  ROOM_SETUP_TIP_LINES,
} from "@/domains/game/setup/constants/roomSetupTipContent.js"
import {
  ROOM_SETUP_TIP_ANCHOR_INLINE_CLASS,
  ROOM_SETUP_TIP_ANCHOR_MOBILE_CLASS,
  ROOM_SETUP_TIP_BODY_CLASS,
  ROOM_SETUP_TIP_BUTTON_CLASS,
  ROOM_SETUP_TIP_BUTTON_INLINE_CLASS,
  ROOM_SETUP_TIP_BUTTON_IMG_CLASS,
  ROOM_SETUP_TIP_BUTTON_SRC,
  ROOM_SETUP_TIP_TRIGGER_LABEL,
} from "@/domains/game/setup/constants/roomSetupTipLayout.js"
import PublicAsset from "@/shared/ui/PublicAsset.jsx"
import ConfirmButton from "@m/shared/ui/modal/parchment/ConfirmButton.jsx"
import ParchmentFrame from "@m/shared/ui/modal/parchment/ParchmentFrame.jsx"
import SheetPortal from "@m/shared/ui/sheet/SheetPortal.jsx"

const VARIANT = getInGameParchmentModalVariant("roomSetupTip")

export default function RoomSetupTipClickGuide({ placement = "corner" } = {}) {
  const anchorClass =
    placement === "inline" ? ROOM_SETUP_TIP_ANCHOR_INLINE_CLASS : ROOM_SETUP_TIP_ANCHOR_MOBILE_CLASS
  const buttonClass =
    placement === "inline" ? ROOM_SETUP_TIP_BUTTON_INLINE_CLASS : ROOM_SETUP_TIP_BUTTON_CLASS
  const [open, setOpen] = useState(false)
  const confirmRef = useRef(null)

  useEffect(() => {
    if (!open) return undefined
    confirmRef.current?.focus({ preventScroll: true })
  }, [open])

  const close = () => setOpen(false)

  return (
    <>
      <div className={anchorClass}>
        <button
          type="button"
          className={buttonClass}
          aria-label={ROOM_SETUP_TIP_TRIGGER_LABEL}
          aria-expanded={open}
          data-testid="room-setup-tip-trigger"
          data-sfx-kind="ui-confirm"
          onClick={() => setOpen(true)}
        >
          <PublicAsset src={ROOM_SETUP_TIP_BUTTON_SRC} alt="" className={ROOM_SETUP_TIP_BUTTON_IMG_CLASS} />
        </button>
      </div>

      <SheetPortal open={open} onClose={close}>
        <div data-room-setup-tip-modal="" data-testid="room-setup-tip-modal">
          <button
            type="button"
            aria-label={VARIANT.backdropLabel}
            className={VARIANT.backdropClass}
            data-sfx-kind="ui-cancel"
            onClick={close}
          />
          <div className={VARIANT.wrapClass}>
            <div
              role="dialog"
              aria-modal="true"
              aria-label={VARIANT.dialogLabel}
              className={VARIANT.panelClass}
            >
              <ParchmentFrame scrollContent={false}>
                <RoomSetupTipTitle />
                <div className={ROOM_SETUP_TIP_BODY_CLASS} data-room-setup-tip-body="">
                  <p>{ROOM_SETUP_TIP_HEADING}</p>
                  {ROOM_SETUP_TIP_LINES.map((line) => <p key={line.maxPlayers}>{line.text}</p>)}
                  <p>{ROOM_SETUP_TIP_LEGEND}</p>
                </div>
                <ConfirmButton ref={confirmRef} onClick={close} raised label={PARCHMENT_CONFIRM_LABEL} />
              </ParchmentFrame>
            </div>
          </div>
        </div>
      </SheetPortal>
    </>
  )
}