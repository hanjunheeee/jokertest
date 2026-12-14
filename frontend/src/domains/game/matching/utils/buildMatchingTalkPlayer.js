// 대기방 카톡형 채팅 초상: 방 명단 외형 + 내 계정은 지갑 장착값 우선
import { INGAME_PLAYER_STATUS } from "@/domains/game/shared/constants/ingamePlayerStatus.js"
import { isUsableCosmeticItemId } from "@/domains/game/ingame/utils/ingamePlayerCosmetics.js"

export function buildMatchingTalkPlayer(seated, { myUuid = null, loadout = null } = {}) {
  if (!seated?.uuid) return null

  let accountProfilePhotoId = seated.accountProfilePhotoId ?? null
  let accountProfileBorderId = seated.accountProfileBorderId ?? null

  if (myUuid && seated.uuid === myUuid && loadout) {
    if (isUsableCosmeticItemId(loadout.selectedProfilePhotoId)) {
      accountProfilePhotoId = loadout.selectedProfilePhotoId
    }
    if (isUsableCosmeticItemId(loadout.selectedProfileBorderId)) {
      accountProfileBorderId = loadout.selectedProfileBorderId
    }
  }

  return {
    id: seated.uuid,
    nickname: seated.nickname ?? "",
    status: INGAME_PLAYER_STATUS.ALIVE,
    accountProfilePhotoId,
    accountProfileBorderId,
  }
}