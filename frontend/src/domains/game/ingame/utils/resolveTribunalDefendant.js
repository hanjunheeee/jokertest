// 재판 연출 피고 카드: 세션 목록 우선, 없으면 판 명단(장착 프로필·카드 테두리)으로 만듦
// PC 재판 Gate·모바일 useTribunalPresentation이 사용
import { INGAME_PLAYER_STATUS } from "../../shared/constants/ingamePlayerStatus.js"
import { buildInGamePreviewPlayers } from "./buildInGamePreviewPlayers.js"
import { mergeSourcePlayerWithPreview } from "./mergeSourcePlayerWithPreview.js"
import { resolveAccountProfileAssets } from "../../../../shared/utils/resolveAccountProfileAssets.js"
import { shouldOverlayRosterCosmetics } from "./ingamePlayerCosmetics.js"

const UNKNOWN_DEFENDANT_NICKNAME = "알 수 없는 플레이어"

function previewSlot(themeIndex) {
  const idx = Number.isInteger(themeIndex) && themeIndex >= 0 ? themeIndex : 0
  const previews = buildInGamePreviewPlayers(idx + 1)
  return previews[idx] ?? previews[0]
}

function rosterToSourcePlayer(rosterPlayer) {
  const entry = {
    id: rosterPlayer.uuid,
    name: rosterPlayer.nickname,
    connected: rosterPlayer.isConnected !== false,
    alive: rosterPlayer.alive !== false,
    ...(Number.isInteger(rosterPlayer.themeIndex) ? { themeIndex: rosterPlayer.themeIndex } : {}),
  }
  if (rosterPlayer.isParticipating === false) entry.left = true
  if (Object.hasOwn(rosterPlayer, "accountProfilePhotoId")) {
    entry.accountProfilePhotoId = rosterPlayer.accountProfilePhotoId
  }
  if (Object.hasOwn(rosterPlayer, "accountProfileBorderId")) {
    entry.accountProfileBorderId = rosterPlayer.accountProfileBorderId
  }
  if (Object.hasOwn(rosterPlayer, "accountCardFrameId")) {
    entry.accountCardFrameId = rosterPlayer.accountCardFrameId
  }
  if (Object.hasOwn(rosterPlayer, "accountTotalGames")) {
    entry.accountTotalGames = rosterPlayer.accountTotalGames
  }
  if (Object.hasOwn(rosterPlayer, "accountWinRate")) {
    entry.accountWinRate = rosterPlayer.accountWinRate
  }
  return entry
}


function buildFromRosterOnly(rosterPlayer) {
  return mergeSourcePlayerWithPreview(
    rosterToSourcePlayer(rosterPlayer),
    previewSlot(rosterPlayer.themeIndex),
  )
}

function buildUnknownDefendant(defendantUuid, rosterPlayer) {
  if (rosterPlayer) return buildFromRosterOnly(rosterPlayer)

  const { portraitSrc, frameSrc } = resolveAccountProfileAssets({})
  return {
    id: defendantUuid,
    nickname: UNKNOWN_DEFENDANT_NICKNAME,
    portraitSrc,
    frameSrc,
    status: INGAME_PLAYER_STATUS.ALIVE,
    theme: null,
  }
}

export function resolveTribunalDefendant(defendantUuid, { getPlayerById, rosterPlayers } = {}) {
  if (!defendantUuid) return null

  const rosterPlayer = (rosterPlayers ?? []).find((player) => player?.uuid === defendantUuid) ?? null
  const sessionPlayer = typeof getPlayerById === "function" ? getPlayerById(defendantUuid) : null

  if (sessionPlayer) {
    const rosterSource = rosterPlayer ? rosterToSourcePlayer(rosterPlayer) : null
    if (rosterSource && shouldOverlayRosterCosmetics(sessionPlayer, rosterSource)) {
      return mergeSourcePlayerWithPreview(rosterSource, sessionPlayer)
    }
    return sessionPlayer
  }

  if (rosterPlayer) return buildFromRosterOnly(rosterPlayer)

  return buildUnknownDefendant(defendantUuid, null)
}