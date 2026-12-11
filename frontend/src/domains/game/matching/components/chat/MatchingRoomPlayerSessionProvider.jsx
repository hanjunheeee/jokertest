// 대기방 채팅용 플레이어 세션: 방에 앉은 사람 목록으로 채팅 줄 테마·이름 찾기
// PC 클로즈업(InGameChatMessageRow)이 InGamePlayerSessionContext를 쓸 때 감쌈
import { useMemo } from "react"
import { useAuthStore } from "@/domains/auth/store/auth.store.js"
import { InGamePlayerSessionContext } from "@/domains/game/ingame/components/InGamePlayerSessionContext.js"
import { useInGamePlayerSession } from "@/domains/game/ingame/hooks/useInGamePlayerSession.js"
import { useMatchingStore } from "../../store/matchingStore.js"

export function MatchingRoomPlayerSessionProvider({ children }) {
  const myUuid = useAuthStore((s) => s.user?.uuid ?? null)
  const roomPlayers = useMatchingStore((s) => s.players ?? [])

  const sourcePlayers = useMemo(
    () => roomPlayers
      .filter((player) => player?.uuid)
      .map((player) => ({
        id: player.uuid,
        name: player.nickname ?? "",
        alive: true,
        connected: true,
        left: false,
      })),
    [roomPlayers],
  )

  const session = useInGamePlayerSession({
    sourcePlayers,
    localPlayerId: myUuid,
  })

  return (
    <InGamePlayerSessionContext.Provider value={session}>
      {children}
    </InGamePlayerSessionContext.Provider>
  )
}