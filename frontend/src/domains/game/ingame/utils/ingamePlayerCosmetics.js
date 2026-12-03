// 인게임 카드 외형: 장착 id 판별·미리보기 칸 구분·기본(마이페이지 기본) 그림
// mergeSourcePlayerWithPreview·resolveTribunalDefendant·플레이어 세션 Provider가 사용
import { SKIN_CARD_WEAR_DEFAULT_CARD_FRAME_ID } from "../../../user/constants/skinCardWear/skinCardWearCatalog.js"
import { DEFAULT_PROFILE_PHOTO_ITEM_ID } from "../../../user/constants/profileEditLayout.js"
import { INGAME_PLAYER_ASSETS } from "../constants/board/ingamePlayerAssets.js"
import { resolveInGameAccountProfilePhotoSrc } from "./ingameAccountProfilePhoto.js"
import { resolveAccountCardFrameSrc } from "./pickInGamePlayerFrame.js"

export function isUsableCosmeticItemId(value) {
  return typeof value === "string" && value.length > 0
}

export function isInGamePreviewSlotId(id) {
  return typeof id === "string" && id.startsWith("player-slot-")
}

export function resolveMergedPlayerPortraitSrc(player, previewPortraitSrc) {
  const photoId = isUsableCosmeticItemId(player.accountProfilePhotoId)
    ? player.accountProfilePhotoId
    : DEFAULT_PROFILE_PHOTO_ITEM_ID
  const fromAccount = resolveInGameAccountProfilePhotoSrc(photoId)
  if (fromAccount) return fromAccount
  if (isInGamePreviewSlotId(player.id) && previewPortraitSrc) return previewPortraitSrc
  return resolveInGameAccountProfilePhotoSrc(DEFAULT_PROFILE_PHOTO_ITEM_ID)
}

export function resolveMergedPlayerFrameSrc(player, previewFrameSrc) {
  const frameId = isUsableCosmeticItemId(player.accountCardFrameId)
    ? player.accountCardFrameId
    : SKIN_CARD_WEAR_DEFAULT_CARD_FRAME_ID
  const fromAccount = resolveAccountCardFrameSrc(frameId)
  if (fromAccount) return fromAccount
  if (isInGamePreviewSlotId(player.id) && previewFrameSrc) return previewFrameSrc
  return resolveAccountCardFrameSrc(SKIN_CARD_WEAR_DEFAULT_CARD_FRAME_ID) ?? INGAME_PLAYER_ASSETS.cardFrame
}

// 명단 장착 정보로 세션 카드(더미 슬롯 그림)를 덮어써야 하는지
export function shouldOverlayRosterCosmetics(sessionPlayer, rosterSource) {
  if (!sessionPlayer || !rosterSource) return false
  const rosterHasPhoto = isUsableCosmeticItemId(rosterSource.accountProfilePhotoId)
  const rosterHasFrame = isUsableCosmeticItemId(rosterSource.accountCardFrameId)
  if (!rosterHasPhoto && !rosterHasFrame) return false
  if (isInGamePreviewSlotId(sessionPlayer.id)) return false

  const sessionPhotoOk = !rosterHasPhoto
    || (isUsableCosmeticItemId(sessionPlayer.accountProfilePhotoId)
      && sessionPlayer.accountProfilePhotoId === rosterSource.accountProfilePhotoId)
  const sessionFrameOk = !rosterHasFrame
    || (isUsableCosmeticItemId(sessionPlayer.accountCardFrameId)
      && sessionPlayer.accountCardFrameId === rosterSource.accountCardFrameId)

  return !(sessionPhotoOk && sessionFrameOk)
}