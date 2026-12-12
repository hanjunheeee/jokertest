// 대기방 채팅 소켓: 말 보내기·신고 보내기(답 기다림)·받기
// hooks/useMatchingRoomChatPanel이 씀, 서버는 backend/socket/matchmaking/room/chat.js
import { CHECK_TIMEOUT_MS } from '../constants/roomTiming.js'

// 말 보내기 → { ok:true, message } / { ok:false, code }
export const sendRoomChat = (socket, payload) =>
  socket.timeout(CHECK_TIMEOUT_MS).emitWithAck('submit_room_chat_message', payload)

// 남의 말 신고 → { ok:true, reportId } / { ok:false, code }
export const sendRoomChatReport = (socket, payload) =>
  socket.timeout(CHECK_TIMEOUT_MS).emitWithAck('report_room_chat_message', payload)

// 방 말 받기, 끊는 함수 돌려줌
export function onRoomChat(socket, handler) {
  socket.on('room_chat_message_received', handler)
  return () => socket.off('room_chat_message_received', handler)
}
