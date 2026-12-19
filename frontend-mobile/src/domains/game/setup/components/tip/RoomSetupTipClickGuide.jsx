// 모바일 방 설정·방 만들기: 목록 우측 상단 퀘스천마크, 누르면 화면 가운데 tip 팝업
import { useEffect, useState } from "react"
import { getInGameParchmentModalVariant } from "@/domains/game/ingame/constants/parchment/ingameParchmentModalVariants.js"
import RoomSetupTipPanel from "@/domains/game/setup/components/tip/RoomSetupTipPanel.jsx"
import {
  ROOM_SETUP_TIP_ANCHOR_INLINE_CLASS,
  ROOM_SETUP_TIP_ANCHOR_MOBILE_CLASS,
  ROOM_SETUP_TIP_BUTTON_CLASS,
  ROOM_SETUP_TIP_BUTTON_IMG_CLASS,
  ROOM_SETUP_TIP_BUTTON_INLINE_CLASS,
  ROOM_SETUP_TIP_BUTTON_SRC,
  ROOM_SETUP_TIP_MODAL_CLOSE_BTN_CLASS,
  ROOM_SETUP_TIP_MODAL_CLOSE_BTN_IMG_CLASS,
  ROOM_SETUP_TIP_MODAL_FRAME_MOBILE_CLASS,
  ROOM_SETUP_TIP_MODAL_SHELL_CLASS,
  ROOM_SETUP_TIP_MODAL_WRAP_MOBILE_CLASS,
  ROOM_SETUP_TIP_TRIGGER_LABEL,
} from "@/domains/game/setup/constants/roomSetupTipLayout.js"
import PublicAsset from "@/shared/ui/PublicAsset.jsx"
import CloseButton from "@m/shared/ui/button/CloseButton.jsx"
import SheetPortal from "@m/shared/ui/sheet/SheetPortal.jsx"

const VARIANT = getInGameParchmentModalVariant("roomSetupTip")

export default function RoomSetupTipClickGuide({ placement = "corner" } = {}) {
  const anchorClass =
    placement === "inline" ? ROOM_SETUP_TIP_ANCHOR_INLINE_CLASS : ROOM_SETUP_TIP_ANCHOR_MOBILE_CLASS
  const buttonClass =
    placement === "inline" ? ROOM_SETUP_TIP_BUTTON_INLINE_CLASS : ROOM_SETUP_TIP_BUTTON_CLASS
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (!open || typeof document === "undefined") return undefined
    document.querySelector('[data-testid="room-setup-tip-close"]')?.focus({ preventScroll: true })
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
          <div className={ROOM_SETUP_TIP_MODAL_WRAP_MOBILE_CLASS}>
            <div
              role="dialog"
              aria-modal="true"
              aria-label={VARIANT.dialogLabel}
              className={VARIANT.panelClass}
            >
              <div className={ROOM_SETUP_TIP_MODAL_SHELL_CLASS}>
                <CloseButton
                  label={VARIANT.backdropLabel}
                  onClick={close}
                  data-sfx-kind="ui-cancel"
                  data-testid="room-setup-tip-close"
                  className={ROOM_SETUP_TIP_MODAL_CLOSE_BTN_CLASS}
                  iconClassName={ROOM_SETUP_TIP_MODAL_CLOSE_BTN_IMG_CLASS}
                />
                <RoomSetupTipPanel
                  layout="modal"
                  frameClassName={ROOM_SETUP_TIP_MODAL_FRAME_MOBILE_CLASS}
                />
              </div>
            </div>
          </div>
        </div>
      </SheetPortal>
    </>
  )
}