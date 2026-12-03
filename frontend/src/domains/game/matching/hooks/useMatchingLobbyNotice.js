// 방 목록에 뜰 로비 안내 문구 (추방 등): 스토어에 쌓인 글 읽기·닫기
// MultiplayEntryPage(데스크톱·모바일)가 씀
import { useMatchingStore } from "../store/matchingStore.js"

export function useMatchingLobbyNotice() {
  const notice = useMatchingStore((s) => s.matchingLobbyNotice)
  const dismiss = useMatchingStore((s) => s.dismissMatchingLobbyNotice)
  return { notice, dismiss }
}