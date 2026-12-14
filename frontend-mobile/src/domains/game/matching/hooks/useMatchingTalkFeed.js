// 대기방 카톡형 채팅 목록: 방 인원·내 uuid로 말풍선 묶음
import { useCallback, useMemo } from "react"
import { useAuthStore } from "@/domains/auth/store/auth.store.js"
import { useEconomyStore } from "@/domains/economy/store/economy.store.js"
import { useMatchingStore } from "@/domains/game/matching/store/matchingStore.js"
import { buildMatchingTalkPlayer } from "@/domains/game/matching/utils/buildMatchingTalkPlayer.js"
import { buildTalkFeed } from "@m/domains/game/ingame/utils/talk/buildTalkFeed.js"

export function useMatchingTalkFeed(messages = []) {
  const myUuid = useAuthStore((s) => s.user?.uuid ?? null)
  const loadout = useEconomyStore((s) => s.loadout)
  const roomPlayers = useMatchingStore((s) => s.players ?? [])

  const nameOf = useCallback(
    (id) => roomPlayers.find((player) => player?.uuid === id)?.nickname ?? "",
    [roomPlayers],
  )

  const getPlayerById = useCallback(
    (id) => {
      const seated = roomPlayers.find((player) => player?.uuid === id)
      return buildMatchingTalkPlayer(seated, { myUuid, loadout })
    },
    [roomPlayers, myUuid, loadout],
  )

  const sessionPlayers = useMemo(
    () => roomPlayers
      .filter((player) => player?.uuid)
      .map((player) => buildMatchingTalkPlayer(player, { myUuid, loadout }))
      .filter(Boolean),
    [roomPlayers, myUuid, loadout],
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