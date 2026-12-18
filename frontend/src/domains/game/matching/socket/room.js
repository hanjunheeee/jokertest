// 대기방 요청 보내기: 방 확인·게임 시작·준비·방 삭제·나가기
// hooks/room·useMatchingPage·useMatchingRoomKick이 씀
// 소켓은 부르는 쪽이 잡은 것을 받음 (응답 올 때 그 소켓이 아직 지금 소켓인지 비교하려고)
import { getSocket } from '@/shared/socket/socketClient.js'
import { CHECK_TIMEOUT_MS, READY_TIMEOUT_MS, START_TIMEOUT_MS } from '../constants/roomTiming.js'

// 지금 내 방 묻기 (응답 기다림), 대기방 방 확인은 { kickNotice: true }를 실어 끊긴 동안 추방 안내도 받음
export const askRoom = (socket, payload = {}) => socket.timeout(CHECK_TIMEOUT_MS).emitWithAck('get_current_room', payload)

// 방 확인·방 목록 답의 추방 안내를 띄웠다고 알림 (답 안 기다림) → 서버가 그 안내를 지움
// 예: sendKickNoticeSeen(socket, "n-1") → emit('kick_notice_seen', { id: "n-1" })
export const sendKickNoticeSeen = (socket, id) => socket.emit('kick_notice_seen', { id })

// 지금 내 방 묻기 (콜백으로 받음, 강퇴 전 소속 확인용)
// 응답이 시간 안에 안 오면 null로 한 번만 부름 (끊겨도 소속 확인이 끝나게)
export const askRoomCb = (socket, done) => {
  let settled = false
  const finish = (response) => {
    if (settled) return
    settled = true
    window.clearTimeout(timer)
    done(response)
  }
  const timer = window.setTimeout(() => finish(null), CHECK_TIMEOUT_MS)
  socket.emit('get_current_room', {}, finish)
}

// 게임 시작 요청
export const sendStart = (socket, payload) =>
  socket.timeout(START_TIMEOUT_MS).emitWithAck('start_game', payload)

// 준비 바꾸기 요청
export const sendReady = (socket, payload) =>
  socket.timeout(READY_TIMEOUT_MS).emitWithAck('set_ready', payload)

// 방 삭제 요청 (응답 기다림, 성공하면 방 삭제 방송도 옴)
export const sendDeleteRoom = (socket) =>
  socket.timeout(CHECK_TIMEOUT_MS).emitWithAck('delete_room', {})

// 방 나가기: 응답 안 기다림, 지금 소켓으로 보냄
export const leaveRoom = () => getSocket()?.emit('leave_room')

// 개발용 대기방 흐름 기록을 서버 터미널에도 보냄 (응답 안 기다림, debug/matchingFlowTrace가 씀)
export const sendMatchingFlowTrace = (socket, body) => socket.emit('debug_matching_flow', body)
