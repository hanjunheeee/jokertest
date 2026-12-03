// 판 명단·내 지갑 장착으로 세션 재료에 빠진 외형 id 채우기
// InGamePlayerSessionProvider가 사용
import { useEconomyStore } from "../../../economy/store/economy.store.js"
import { isUsableCosmeticItemId } from "./ingamePlayerCosmetics.js"

function patchCosmetics(target, patch) {
  const next = { ...target }
  if (!isUsableCosmeticItemId(next.accountProfilePhotoId) && isUsableCosmeticItemId(patch.accountProfilePhotoId)) {
    next.accountProfilePhotoId = patch.accountProfilePhotoId
  }
  if (!isUsableCosmeticItemId(next.accountCardFrameId) && isUsableCosmeticItemId(patch.accountCardFrameId)) {
    next.accountCardFrameId = patch.accountCardFrameId
  }
  if (!isUsableCosmeticItemId(next.accountProfileBorderId) && isUsableCosmeticItemId(patch.accountProfileBorderId)) {
    next.accountProfileBorderId = patch.accountProfileBorderId
  }
  return next
}

export function augmentSourcePlayersAccountCosmetics(sourcePlayers, localPlayerId, gameStatePlayers) {
  if (!Array.isArray(sourcePlayers) || sourcePlayers.length === 0) return sourcePlayers

  const rosterById = new Map((gameStatePlayers ?? []).map((p) => [p.uuid, p]))
  const loadout = useEconomyStore.getState().loadout

  return sourcePlayers.map((player) => {
    let next = player
    const roster = rosterById.get(player.id)
    if (roster) {
      next = patchCosmetics(next, {
        accountProfilePhotoId: roster.accountProfilePhotoId,
        accountProfileBorderId: roster.accountProfileBorderId,
        accountCardFrameId: roster.accountCardFrameId,
      })
    }
    if (player.id === localPlayerId) {
      next = patchCosmetics(next, {
        accountProfilePhotoId: loadout?.selectedProfilePhotoId,
        accountProfileBorderId: loadout?.selectedProfileBorderId,
        accountCardFrameId: loadout?.selectedCardFrameId,
      })
    }
    return next
  })
}