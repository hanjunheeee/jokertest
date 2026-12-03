// 실제 참가자를 미리보기 칸에 덧입히기와 계정 사진 경로 고르기
// 플레이어 세션 훅이 사용
import { INGAME_PLAYER_STATUS } from "../../shared/constants/ingamePlayerStatus.js"
import { resolveInGamePlayerTheme } from "../../../../shared/constants/ingamePlayerTheme.js"
import {
  isInGamePreviewSlotId,
  isUsableCosmeticItemId,
  resolveMergedPlayerFrameSrc,
  resolveMergedPlayerPortraitSrc,
} from "./ingamePlayerCosmetics.js"

// 상태(카드 배지): 판에서 빠져 죽은 사람은 사망, 그다음 끊김, 그다음 생존
// 빠진 사람은 다시 붙어도 판에 못 돌아와서 끊김 배지가 안 맞음 (죽은 채 판에 남은 사람은 끊김 먼저 그대로)
// 배지는 끊김을 먼저 보여 줘서 생사는 alive로 따로 실음 (대상 목록이 죽고 끊긴 사람을 산 사람으로 안 보게)
function playerStatus(player) {
  if (player.left === true && !player.alive) return INGAME_PLAYER_STATUS.DEAD
  if (!player.connected) return INGAME_PLAYER_STATUS.DISCONNECTED
  if (player.alive) return INGAME_PLAYER_STATUS.ALIVE
  return INGAME_PLAYER_STATUS.DEAD
}

// 실제 참가자 값으로 미리보기 칸 덮어쓰기 (계정 사진·카드 테두리가 있으면 그걸 씀)
export function mergeSourcePlayerWithPreview(player, preview) {
  const status = playerStatus(player)

  const portraitSrc = resolveMergedPlayerPortraitSrc(player, preview.portraitSrc)
  const frameSrc = resolveMergedPlayerFrameSrc(player, preview.frameSrc)
  const usingAccountPhoto = isUsableCosmeticItemId(player.accountProfilePhotoId) || !isInGamePreviewSlotId(player.id)
  const usingAccountFrame = isUsableCosmeticItemId(player.accountCardFrameId) || !isInGamePreviewSlotId(player.id)

  return {
    ...preview,
    id: player.id,
    nickname: player.name ?? preview.nickname,
    status,
    alive: player.alive !== false,
    portraitSrc,
    frameSrc,
    ...(Object.hasOwn(player, "role") ? { role: player.role } : {}),
    ...(Object.hasOwn(player, "team") ? { team: player.team } : {}),
    ...(Object.hasOwn(player, "isAlly") ? { isAlly: player.isAlly } : {}),
    ...(Object.hasOwn(player, "themeIndex")
      ? { themeIndex: player.themeIndex, theme: resolveInGamePlayerTheme(player.themeIndex) }
      : {}),
    ...(usingAccountPhoto && isUsableCosmeticItemId(player.accountProfilePhotoId)
      ? { accountProfilePhotoId: player.accountProfilePhotoId }
      : {}),
    ...(Object.hasOwn(player, "accountProfileBorderId")
      ? { accountProfileBorderId: player.accountProfileBorderId }
      : {}),
    ...(usingAccountFrame && isUsableCosmeticItemId(player.accountCardFrameId)
      ? { accountCardFrameId: player.accountCardFrameId }
      : {}),
    ...(Object.hasOwn(player, "accountTotalGames")
      ? { accountTotalGames: player.accountTotalGames }
      : {}),
    ...(Object.hasOwn(player, "accountWinRate")
      ? { accountWinRate: player.accountWinRate }
      : {}),
  }
}

export { resolveInGameAccountProfilePhotoSrc } from "./ingameAccountProfilePhoto.js"
