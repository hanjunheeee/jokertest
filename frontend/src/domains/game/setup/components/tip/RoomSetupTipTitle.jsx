// 방 설정 tip 대제목: 탑레벨 프레임 그림 위에 [tip]
import PublicAsset from "@/shared/ui/PublicAsset.jsx"
import {
  ROOM_SETUP_TIP_TITLE,
  ROOM_SETUP_TIP_TITLE_PLATE_CLASS,
  ROOM_SETUP_TIP_TITLE_PLATE_SRC,
  ROOM_SETUP_TIP_TITLE_TEXT_CLASS,
  ROOM_SETUP_TIP_TITLE_TEXT_POPOVER_CLASS,
  ROOM_SETUP_TIP_TITLE_WRAP_CLASS,
  ROOM_SETUP_TIP_TITLE_WRAP_POPOVER_CLASS,
} from "../../constants/roomSetupTipLayout.js"

export default function RoomSetupTipTitle({ layout = "default" }) {
  const isPopover = layout === "popover"

  return (
    <div
      className={isPopover ? ROOM_SETUP_TIP_TITLE_WRAP_POPOVER_CLASS : ROOM_SETUP_TIP_TITLE_WRAP_CLASS}
      data-room-setup-tip-heading=""
    >
      <PublicAsset src={ROOM_SETUP_TIP_TITLE_PLATE_SRC} alt="" className={ROOM_SETUP_TIP_TITLE_PLATE_CLASS} />
      <h2 className={isPopover ? ROOM_SETUP_TIP_TITLE_TEXT_POPOVER_CLASS : ROOM_SETUP_TIP_TITLE_TEXT_CLASS}>
        {ROOM_SETUP_TIP_TITLE}
      </h2>
    </div>
  )
}