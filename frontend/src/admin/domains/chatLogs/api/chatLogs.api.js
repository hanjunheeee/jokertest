// 채팅 기록 경로 부르기 파일, 채팅 찾기(방·판·회원·한국 날짜·채널·낱말·커서) · 한 줄 지우기 · 한 방 지우기
// ChatLogsPage가 부름 (볼 때·지울 때 서버가 처리 이력을 남김)
import { adminApi } from '@/admin/shared/api/adminClient'

// 빈 칸은 빼고 주소로 (예: { gameId:'g1', q:'' } → 'gameId=g1')
const queryOf = (filters) => new URLSearchParams(Object.entries(filters).filter(([, value]) => value)).toString()

// 응답: { items:[{ id, scope, roomId, roomCode, gameId, channel, dayIndex, phase, sender:{ uuid, nickname }, text, sentAt }], nextBefore, gameEnded? }
export const fetchChatLogs = (filters = {}) => {
  const query = queryOf(filters)
  return adminApi.get(query ? `/chat-logs?${query}` : '/chat-logs')
}

// 사유 꼭 (서버가 비면 400 REASON_REQUIRED) → { deleted }
export const deleteChatLog = (id, reason) => adminApi.send('DELETE', `/chat-logs/${encodeURIComponent(id)}`, { reason })

export const deleteRoomChatLogs = (roomId, reason) => adminApi.send('DELETE', `/chat-logs/rooms/${encodeURIComponent(roomId)}`, { reason })
