// 대기방 채팅 목록 계산 (받은 말 → 화면 줄, 같은 id 한 줄, 개수 상한, 보내기 실패 글)
// hooks/useMatchingRoomChatPanel이 씀, 화면 없이 값만 계산
import { mapJokerChatSanitizeCodeToMessage } from '@/domains/game/ingame/utils/chatText.js'

// 화면에 두는 줄 수 (서버 방 보관 상한과 같음)
export const ROOM_CHAT_MAX_LINES = 200

// 서버 말 → 채팅 칸 줄 모양 (인게임 채팅 줄과 같은 칸), 모양 틀리면 null
// 예: { messageId:'m1', senderUuid:'u1', nickname:'가면1', text:'안녕', sentAt:1 } → { id:'m1', playerId:'u1', senderName:'가면1', text:'안녕', sentAt:1, channel:'DAY' }
export function toRoomChatLine(message) {
  if (message === null || typeof message !== 'object') return null
  const { messageId, senderUuid, nickname, text, sentAt } = message
  if (typeof messageId !== 'string' || !messageId || typeof senderUuid !== 'string' || !senderUuid) return null
  if (typeof text !== 'string' || !Number.isFinite(sentAt)) return null
  return {
    id: messageId,
    playerId: senderUuid,
    senderName: typeof nickname === 'string' ? nickname : '',
    text,
    sentAt,
    channel: 'DAY',
  }
}

// 줄 하나 붙이기 (답과 방송으로 같은 말이 두 번 와도 한 줄, 넘치면 앞줄부터 버림)
export function appendRoomChatLine(lines, line) {
  if (!line || lines.some((existing) => existing.id === line.id)) return lines
  const next = [...lines, line]
  return next.length > ROOM_CHAT_MAX_LINES ? next.slice(next.length - ROOM_CHAT_MAX_LINES) : next
}

// 보내기 거절 코드 → 입력 칸 아래 글 (글 검사 코드는 인게임 채팅 글 그대로)
const SEND_ERROR_MESSAGES = {
  RATE_LIMITED: '메시지를 너무 빨리 보내고 있습니다. 잠시 후 다시 보내 주세요.',
  NOT_IN_ROOM: '방에 있을 때만 채팅할 수 있습니다.',
  ADMISSION_PENDING: '입장 처리가 끝난 뒤 채팅할 수 있습니다.',
}
export function roomChatSendErrorMessage(code) {
  return SEND_ERROR_MESSAGES[code] ?? mapJokerChatSanitizeCodeToMessage(code)
}
