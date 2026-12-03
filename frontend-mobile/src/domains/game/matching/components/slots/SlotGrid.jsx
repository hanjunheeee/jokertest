// 대기방 자리 그림: 한 줄 5칸, 준비 여부는 실루엣·data-ready, 비워 둔 방장 자리 표시
// MatchingBoard가 틀 안에 사용, 줄 나누기·접근성 이름·test id는 데스크톱 MatchingPartySlots와 맞춤
import MatchingParticipantSeat from "@/domains/game/matching/components/MatchingParticipantSeat.jsx"
import { GAME_MATCHING_ASSETS } from "@/domains/game/matching/constants/gameMatchingAssets.js"
import { PLAYER_SLOT_COLUMNS, chunkPlayerSlots } from "@/domains/game/matching/utils/chunkPlayerSlots.js"
import PublicAsset from "@/shared/ui/PublicAsset.jsx"
import {
  RESERVED_HOST_IMG_CLASS,
  RESERVED_HOST_LABEL_CLASS,
  SLOT_COMPACT_CLASS,
  SLOT_LARGE_CLASS,
  SLOT_NOT_READY_OFFSET_CLASS,
  SLOT_SILHOUETTE_FRAME_COMPACT,
  SLOT_SILHOUETTE_FRAME_LARGE,
  MATCHING_SEAT_NICKNAME_TAG,
} from "../../constants/matchingMobileStyles.js"

// 자리 줄 묶음 (두 줄 이상이면 작은 그림, 예약석은 흐린 실루엣과 방장 자리 이름표 표시)
export default function SlotGrid({ slots = [] }) {
  const rows = chunkPlayerSlots(slots, PLAYER_SLOT_COLUMNS)
  const slotClass = rows.length > 1 ? SLOT_COMPACT_CLASS : SLOT_LARGE_CLASS
  const silhouetteFrameClass = rows.length > 1 ? SLOT_SILHOUETTE_FRAME_COMPACT : SLOT_SILHOUETTE_FRAME_LARGE

  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-[1.05cqw]">
      {rows.map((row, rowIndex) => (
        <div key={rowIndex} className="flex items-end justify-center gap-[1.75cqw]">
          {row.map((slot) => (
            slot.reservedHost ? (
              <div
                key={slot.id}
                className="relative flex flex-col items-center"
                data-reserved-host=""
                data-testid="matching-reserved-host-slot"
              >
                <PublicAsset
                  src={GAME_MATCHING_ASSETS.silhouetteNotReady}
                  alt="비워 둔 방장 자리"
                  className={`${slotClass} ${SLOT_NOT_READY_OFFSET_CLASS} ${RESERVED_HOST_IMG_CLASS}`}
                />
                <span className={RESERVED_HOST_LABEL_CLASS} aria-hidden="true">방장 자리</span>
              </div>
            ) : (
              <MatchingParticipantSeat
                key={slot.id}
                slot={slot}
                slotClass={slotClass}
                notReadyOffsetClass={SLOT_NOT_READY_OFFSET_CLASS}
                silhouetteFrameClass={silhouetteFrameClass}
                nicknameTagLook={MATCHING_SEAT_NICKNAME_TAG}
              />
            )
          ))}
        </div>
      ))}
    </div>
  )
}
