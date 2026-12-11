// 대기방 카톡형 채팅 목록: 방 인원·내 uuid로 말풍선 묶음
import { useCallback, useMemo } from "react"
import { useAuthStore } from "@/domains/auth/store/auth.store.js"
import { useMatchingStore } from "@/domains/game/matching/store/matchingStore.js"
import { INGAME_PLAYER_STATUS } from "@/domains/game/shared/constants/ingamePlayerStatus.js"
import { buildTalkFeed } from "@m/domains/game/ingame/utils/talk/buildTalkFeed.js"

export function useMatchingTalkFeed(messages = []) {
  const myUuid = useAuthStore((s) => s.user?.uuid ?? null)
  const roomPlayers = useMatchingStore((s) => s.players ?? [])

  const nameOf = useCallback(
    (id) => roomPlayers.find((player) => player?.uuid === id)?.nickname ?? "",
    [roomPlayers],
  )

  const getPlayerById = useCallback(
    (id) => {
      const seated = roomPlayers.find((player) => player?.uuid === id)
      if (!seated) return null
      return {
        id: seated.uuid,
        nickname: seated.nickname ?? "",
        status: INGAME_PLAYER_STATUS.ALIVE,
      }
    },
    [roomPlayers],
  )

  const sessionPlayers = useMemo(
    () => roomPlayers
      .filter((player) => player?.uuid)
      .map((player) => ({
        id: player.uuid,
        nickname: player.nickname ?? "",
        status: INGAME_PLAYER_STATUS.ALIVE,
      })),
    [roomPlayers],
  )

  const lines = useMemo(
    () => buildTalkFeed({
      messages,
      notices: [],
      emojis: [],
      localPlayerId: myUuid,
      joker: false,
      nameOf,
    }),
    [messages, myUuid, nameOf],
  )

  return { lines, getPlayerById, sessionPlayers }
}