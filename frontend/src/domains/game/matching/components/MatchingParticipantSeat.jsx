// 대기방 참가 자리: 실루엣 위 닉네임 태그(추천친구 태그.webp) (PC·모바일 SlotGrid / MatchingPartySlots가 같이 씀)
import { GAME_MATCHING_ASSETS } from "../constants/gameMatchingAssets.js"
import PublicAsset from "@/shared/ui/PublicAsset"

export default function MatchingParticipantSeat({
  slot,
  slotClass,
  notReadyOffsetClass,
  silhouetteFrameClass,
  wrapClassName = "relative flex flex-col items-center",
  nicknameTagLook,
}) {
  const nickname = String(slot.nickname ?? "").trim() || "닉네임 없음"
  const ready = Boolean(slot.ready)
  const silhouetteAlt = ready ? "준비 완료한 참가자" : "준비 전 참가자"

  return (
    <div
      className={wrapClassName}
      data-testid="matching-participant-seat"
      data-ready={ready ? "" : undefined}
    >
      <span
        className={nicknameTagLook.wrap}
        data-testid="matching-seat-nickname"
        title={nickname}
      >
        <PublicAsset
          src={GAME_MATCHING_ASSETS.nicknameTag}
          alt=""
          aria-hidden
          className={nicknameTagLook.img}
        />
        <span className={nicknameTagLook.label}>{nickname}</span>
      </span>
      <div className={silhouetteFrameClass}>
        <PublicAsset
          src={ready ? GAME_MATCHING_ASSETS.silhouetteReady : GAME_MATCHING_ASSETS.silhouetteNotReady}
          alt={`${nickname}, ${silhouetteAlt}`}
          className={`${slotClass}${ready ? "" : ` ${notReadyOffsetClass}`}`}
        />
      </div>
    </div>
  )
}