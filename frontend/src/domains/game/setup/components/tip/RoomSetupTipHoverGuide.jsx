// PC 방 설정·방 만들기: 목록 우측 상단 퀘스천마크, hover 시 옆에 양피지 tip
import { useCallback, useState } from "react"
import InGameParchmentPanelBase from "@/domains/game/ingame/components/parchment/InGameParchmentPanelBase.js"
import PublicAsset from "@/shared/ui/PublicAsset.jsx"
import RoomSetupTipTitle from "./RoomSetupTipTitle.jsx"
import {
  ROOM_SETUP_TIP_HEADING,
  ROOM_SETUP_TIP_LEGEND,
  ROOM_SETUP_TIP_LINES,
} from "../../constants/roomSetupTipContent.js"
import {
  ROOM_SETUP_TIP_ANCHOR_INLINE_CLASS,
  ROOM_SETUP_TIP_ANCHOR_PC_CLASS,
  ROOM_SETUP_TIP_BODY_CLASS,
  ROOM_SETUP_TIP_BUTTON_CLASS,
  ROOM_SETUP_TIP_BUTTON_INLINE_CLASS,
  ROOM_SETUP_TIP_BUTTON_IMG_CLASS,
  ROOM_SETUP_TIP_BUTTON_SRC,
  ROOM_SETUP_TIP_POPOVER_PANEL_CLASS,
  ROOM_SETUP_TIP_POPOVER_PARCHMENT,
  ROOM_SETUP_TIP_POPOVER_WRAP_CLASS,
  ROOM_SETUP_TIP_TRIGGER_LABEL,
} from "../../constants/roomSetupTipLayout.js"

export default function RoomSetupTipHoverGuide({ placement = "corner" } = {}) {
  const anchorClass =
    placement === "inline" ? ROOM_SETUP_TIP_ANCHOR_INLINE_CLASS : ROOM_SETUP_TIP_ANCHOR_PC_CLASS
  const buttonClass =
    placement === "inline" ? ROOM_SETUP_TIP_BUTTON_INLINE_CLASS : ROOM_SETUP_TIP_BUTTON_CLASS
  const [open, setOpen] = useState(false)
  const show = useCallback(() => setOpen(true), [])
  const hide = useCallback(() => setOpen(false), [])

  return (
    <div
      className={anchorClass}
      onMouseEnter={show}
      onMouseLeave={hide}
      onFocus={show}
      onBlur={(event) => {
        if (event.currentTarget.contains(event.relatedTarget)) return
        hide()
      }}
    >
      <button
        type="button"
        className={buttonClass}
        aria-label={ROOM_SETUP_TIP_TRIGGER_LABEL}
        aria-expanded={open}
        data-testid="room-setup-tip-trigger"
        data-sfx-kind="ui-confirm"
      >
        <PublicAsset src={ROOM_SETUP_TIP_BUTTON_SRC} alt="" className={ROOM_SETUP_TIP_BUTTON_IMG_CLASS} />
      </button>

      {open ? (
        <div className={ROOM_SETUP_TIP_POPOVER_WRAP_CLASS} data-room-setup-tip-popover="" data-testid="room-setup-tip-popover">
          <div
            role="dialog"
            aria-modal="false"
            aria-label={ROOM_SETUP_TIP_TRIGGER_LABEL}
            className={ROOM_SETUP_TIP_POPOVER_PANEL_CLASS}
          >
            <InGameParchmentPanelBase {...ROOM_SETUP_TIP_POPOVER_PARCHMENT}>
              <RoomSetupTipTitle layout="popover" />
              <div className={ROOM_SETUP_TIP_BODY_CLASS} data-room-setup-tip-body="">
                <p>{ROOM_SETUP_TIP_HEADING}</p>
                {ROOM_SETUP_TIP_LINES.map((line) => <p key={line.maxPlayers}>{line.text}</p>)}
                <p>{ROOM_SETUP_TIP_LEGEND}</p>
              </div>
            </InGameParchmentPanelBase>
          </div>
        </div>
      ) : null}
    </div>
  )
}