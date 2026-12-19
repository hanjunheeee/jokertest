// 방 설정 tip 팝업: 최대플레이어 팁 프레임(TIP 명패 일체) + 중제목·목록·하단 탑레벨 명패 풀이
import { useState } from "react"
import PublicAsset from "@/shared/ui/PublicAsset.jsx"
import {
  formatRoomSetupTipPlayerCount,
  ROOM_SETUP_TIP_HEADING,
  ROOM_SETUP_TIP_LEGEND,
  ROOM_SETUP_TIP_LINES,
} from "../../constants/roomSetupTipContent.js"
import {
  ROOM_SETUP_TIP_FALLBACK_FRAME_CLASS,
  ROOM_SETUP_TIP_FRAME_IMG_CLASS,
  ROOM_SETUP_TIP_FRAME_IMG_MOBILE_CLASS,
  ROOM_SETUP_TIP_FRAME_SRC,
  ROOM_SETUP_TIP_HEADING_MODAL_CLASS,
  ROOM_SETUP_TIP_HEADING_POPOVER_CLASS,
  ROOM_SETUP_TIP_LEGEND_FRAME_IMG_CLASS,
  ROOM_SETUP_TIP_LEGEND_FRAME_SRC,
  ROOM_SETUP_TIP_LEGEND_PLATE_MODAL_CLASS,
  ROOM_SETUP_TIP_LEGEND_PLATE_POPOVER_CLASS,
  ROOM_SETUP_TIP_LEGEND_PLATE_INNER_CLASS,
  ROOM_SETUP_TIP_LEGEND_TEXT_MODAL_CLASS,
  ROOM_SETUP_TIP_LEGEND_TEXT_POPOVER_CLASS,
  ROOM_SETUP_TIP_LINE_COUNT_CLASS,
  ROOM_SETUP_TIP_LINE_MODAL_CLASS,
  ROOM_SETUP_TIP_LINE_POPOVER_CLASS,
  ROOM_SETUP_TIP_LINE_ROLES_CLASS,
  ROOM_SETUP_TIP_LIST_MODAL_CLASS,
  ROOM_SETUP_TIP_LIST_POPOVER_CLASS,
  ROOM_SETUP_TIP_LIST_WRAP_CLASS,
  ROOM_SETUP_TIP_MAIN_MODAL_CLASS,
  ROOM_SETUP_TIP_MAIN_POPOVER_CLASS,
  ROOM_SETUP_TIP_MODAL_FRAME_CLASS,
  ROOM_SETUP_TIP_POPOVER_FRAME_CLASS,
} from "../../constants/roomSetupTipLayout.js"

export default function RoomSetupTipPanel({ layout = "popover", frameClassName: frameClassNameOverride }) {
  const [frameFailed, setFrameFailed] = useState(false)
  const isPopover = layout === "popover"
  const frameClassName =
    frameClassNameOverride ?? (isPopover ? ROOM_SETUP_TIP_POPOVER_FRAME_CLASS : ROOM_SETUP_TIP_MODAL_FRAME_CLASS)
  const headingClass = isPopover ? ROOM_SETUP_TIP_HEADING_POPOVER_CLASS : ROOM_SETUP_TIP_HEADING_MODAL_CLASS
  const listClass = isPopover ? ROOM_SETUP_TIP_LIST_POPOVER_CLASS : ROOM_SETUP_TIP_LIST_MODAL_CLASS
  const lineClass = isPopover ? ROOM_SETUP_TIP_LINE_POPOVER_CLASS : ROOM_SETUP_TIP_LINE_MODAL_CLASS
  const legendTextClass = isPopover ? ROOM_SETUP_TIP_LEGEND_TEXT_POPOVER_CLASS : ROOM_SETUP_TIP_LEGEND_TEXT_MODAL_CLASS
  const mainClass = isPopover ? ROOM_SETUP_TIP_MAIN_POPOVER_CLASS : ROOM_SETUP_TIP_MAIN_MODAL_CLASS
  const legendPlateClass = isPopover ? ROOM_SETUP_TIP_LEGEND_PLATE_POPOVER_CLASS : ROOM_SETUP_TIP_LEGEND_PLATE_MODAL_CLASS
  const isMobileTipSheet = Boolean(frameClassNameOverride)
  const frameImgClass = isMobileTipSheet ? ROOM_SETUP_TIP_FRAME_IMG_MOBILE_CLASS : ROOM_SETUP_TIP_FRAME_IMG_CLASS

  if (frameFailed) {
    return (
      <div className={ROOM_SETUP_TIP_FALLBACK_FRAME_CLASS} data-parchment-fallback="true" data-room-setup-tip-frame="">
        <p className={headingClass}>{ROOM_SETUP_TIP_HEADING}</p>
        <ul className={`${listClass} mt-4 overflow-hidden`}>
          {ROOM_SETUP_TIP_LINES.map((line) => (
            <li key={line.maxPlayers} className={lineClass}>
              <span className={ROOM_SETUP_TIP_LINE_COUNT_CLASS}>{formatRoomSetupTipPlayerCount(line.maxPlayers)}</span>
              <span className={ROOM_SETUP_TIP_LINE_ROLES_CLASS}>{line.rolesText}</span>
            </li>
          ))}
        </ul>
        <p className="mt-4 font-subheading text-sm font-bold text-[#2a1208]">{ROOM_SETUP_TIP_LEGEND}</p>
      </div>
    )
  }

  return (
    <div className={frameClassName} data-room-setup-tip-frame="">
      <PublicAsset
        src={ROOM_SETUP_TIP_FRAME_SRC}
        alt=""
        aria-hidden
        draggable={false}
        className={frameImgClass}
        onError={() => setFrameFailed(true)}
      />
      <div className={mainClass} data-room-setup-tip-body="">
        <h2 className={headingClass}>{ROOM_SETUP_TIP_HEADING}</h2>
        <div className={ROOM_SETUP_TIP_LIST_WRAP_CLASS}>
          <ul className={listClass}>
            {ROOM_SETUP_TIP_LINES.map((line) => (
              <li key={line.maxPlayers} className={lineClass}>
                <span className={ROOM_SETUP_TIP_LINE_COUNT_CLASS}>{formatRoomSetupTipPlayerCount(line.maxPlayers)}</span>
                <span className={ROOM_SETUP_TIP_LINE_ROLES_CLASS}>{line.rolesText}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className={legendPlateClass} data-room-setup-tip-legend="">
        <div className={ROOM_SETUP_TIP_LEGEND_PLATE_INNER_CLASS}>
          <PublicAsset
            src={ROOM_SETUP_TIP_LEGEND_FRAME_SRC}
            alt=""
            aria-hidden
            draggable={false}
            className={ROOM_SETUP_TIP_LEGEND_FRAME_IMG_CLASS}
          />
          <p className={legendTextClass}>{ROOM_SETUP_TIP_LEGEND}</p>
        </div>
      </div>
    </div>
  )
}