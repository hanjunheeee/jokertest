// 대기방 채팅 파일
// 방에 앉은 사람끼리 말 주고받기 + 남의 말 신고, registerEvents.js가 사건 받아 부름
// 글 검사·간격·금지어 가리기는 인게임 채팅 규칙 그대로, 메모리 보관(chatBuffer, 신고 증거) + 30일 채팅 기록(chatLogWriter, 모아서 DB)
const { randomUUID } = require('node:crypto')
const { sanitizeChatText } = require('../../../game-core/chat/rules')
const { CHAT_MIN_INTERVAL_MS } = require('../../../game-core/chat/constants')
const chatBuffer = require('../../../services/ops/chatBuffer')
const chatLogWriter = require('../../../services/ops/chatLogWriter')
const bannedWords = require('../../../services/ops/bannedWords')
const reportService = require('../../../services/ops/report')
const { isPlainObject } = require('../../common/shape')
const { attempt } = require('../../common/isolate')
const { respond } = require('../../common/replies')
const { getAdmissionAttempt } = require('../admission/attempts')
const { playerRoom, gameRooms } = require('../core/state')
const { isSeatedInRoom, resolveParticipantSockets } = require('./membership')

const ROOM_CHAT_EVENTS = Object.freeze({
    SUBMIT: 'submit_room_chat_message',
    RECEIVED: 'room_chat_message_received',
    REPORT: 'report_room_chat_message',
})

// 방 객체 → (uuid → 마지막 보낸 시각), 방이 없어지면 같이 사라짐
const lastSentByRoom = new WeakMap()

// 신고 저장 의존성 (시험이 DB 대신 메모리 표를 넣음, null이면 진짜)
let reportDeps = null

const reject = (callback, code, message) => respond(callback, { ok: false, code, message })

// 보내기·신고 공통 앞단: 지금 소켓 → 입장 확정 → 그 방에 앉음, 통과면 방 (아니면 거절 답 보내고 null)
// 방 id는 화면 값과 지금 내 방이 같아야 함 (다른 방·옛 방 화면에서 온 요청 거름)
function acceptSeatedRequest(socket, uuid, roomId, callback, getCurrentSocketId) {
    if (socket?.data?.user?.uuid !== uuid || socket?.connected === false
        || (typeof getCurrentSocketId === 'function' && getCurrentSocketId(uuid) !== socket.id)) {
        reject(callback, 'STALE_SOCKET', '연결이 만료되었습니다. 다시 시도해주세요.')
        return null
    }
    if (getAdmissionAttempt(uuid)) {
        reject(callback, 'ADMISSION_PENDING', '입장 처리가 아직 끝나지 않았습니다.')
        return null
    }
    if (playerRoom.get(uuid) !== roomId || !isSeatedInRoom(uuid, roomId)) {
        reject(callback, 'NOT_IN_ROOM', '참여 중인 방이 없습니다.')
        return null
    }
    return gameRooms.get(roomId)
}

// 금지어 가린 글 (가리다 던지면 원문 그대로, 인게임 채팅과 같음)
function maskedText(text) {
    const masked = attempt(() => bannedWords.maskBannedWords(text))
    return masked.threw ? text : masked.value
}

// 받을 사람 = 입장 확정된 앉은 사람의 지금 소켓 (보낸 사람도 받음, 화면은 메시지 id로 한 줄만 둠)
function emitToSeated(io, room, payload) {
    const confirmed = [...room.players.keys()].filter((playerUuid) => !getAdmissionAttempt(playerUuid))
    const sockets = attempt(() => resolveParticipantSockets(io, confirmed, room.id))
    if (sockets.threw) {
        console.error('[대기방 채팅 받는 사람 조회 실패]', { roomId: room.id })
        return
    }
    for (const list of sockets.value.values()) {
        for (const s of list) {
            if (!attempt(() => s.emit(ROOM_CHAT_EVENTS.RECEIVED, payload)).threw) continue
            console.error('[대기방 채팅 전달 실패]', { roomId: room.id })
        }
    }
}

// 말 보내기: { roomId, text } → 답 { ok:true, message } / { ok:false, code, message }
// 보낸 사람·닉네임은 소켓 계정과 방 명단으로 정함 (화면이 실어 보낸 uuid·이름은 안 읽음)
function handleSubmitRoomChatMessage(io, socket, uuid, payload, callback, getCurrentSocketId) {
    if (typeof callback !== 'function') return
    if (!isPlainObject(payload) || typeof payload.roomId !== 'string' || typeof payload.text !== 'string') {
        reject(callback, 'INVALID_PAYLOAD', '잘못된 요청입니다.')
        return
    }
    const room = acceptSeatedRequest(socket, uuid, payload.roomId, callback, getCurrentSocketId)
    if (!room) return

    // 빈 글·150자 넘음·제어 문자는 인게임 채팅과 같은 코드로 거절
    const sanitized = sanitizeChatText(payload.text)
    if (!sanitized.ok) {
        reject(callback, sanitized.code, '메시지를 보낼 수 없습니다.')
        return
    }

    // 마지막으로 보낸 지 0.5초 안 됐으면 거절 (도배 막기, 인게임 채팅 간격과 같음)
    const sentAt = Date.now()
    if (!lastSentByRoom.has(room)) lastSentByRoom.set(room, new Map())
    const lastSent = lastSentByRoom.get(room)
    if (lastSent.has(uuid) && sentAt - lastSent.get(uuid) < CHAT_MIN_INTERVAL_MS) {
        reject(callback, 'RATE_LIMITED', '메시지를 너무 빨리 보내고 있습니다.')
        return
    }
    lastSent.set(uuid, sentAt)

    const message = {
        roomId: room.id,
        messageId: randomUUID(),
        senderUuid: uuid,
        nickname: room.players.get(uuid)?.nickname ?? null,
        text: sanitized.text,
        sentAt,
    }
    // 원문 보관 (신고 증거), 보내는 글만 금지어 가림
    attempt(() => chatBuffer.recordRoomChatMessage(room.id, message))
    // 30일 채팅 기록 (모아 두기만, 실패해도 채팅 전송은 계속)
    attempt(() => chatLogWriter.enqueueChatLog({ ...message, scope: 'ROOM', channel: 'ROOM', roomCode: room.code ?? null }))
    const outbound = { ...message, text: maskedText(message.text) }

    respond(callback, { ok: true, message: outbound })
    emitToSeated(io, room, outbound)
}

// 남의 말 신고: { roomId, messageId, reasonCode, memo? } → 답 { ok:true, reportId } / { ok:false, code, message }
// 대상은 보관 줄의 보낸 사람으로 정함 (report.js), 여기선 신고한 사람이 그 방에 앉았는지만 봄
async function handleReportRoomChatMessage(io, socket, uuid, payload, callback, getCurrentSocketId) {
    if (typeof callback !== 'function') return
    if (!isPlainObject(payload) || typeof payload.roomId !== 'string') {
        reject(callback, 'INVALID_PAYLOAD', '잘못된 요청입니다.')
        return
    }
    const room = acceptSeatedRequest(socket, uuid, payload.roomId, callback, getCurrentSocketId)
    if (!room) return

    try {
        const saved = await reportService.submitRoomChatReport({
            reporterId: uuid,
            roomId: room.id,
            messageId: payload.messageId,
            reasonCode: payload.reasonCode,
            memo: payload.memo,
        }, reportDeps ?? undefined)
        respond(callback, { ok: true, reportId: saved.reportId })
    } catch (error) {
        // 정해 둔 거절(코드 있는 오류)만 그대로, 나머지는 내부 사정이라 숨김
        if (typeof error?.code === 'string' && Number.isInteger(error?.status) && error.status < 500) {
            reject(callback, error.code, error.message)
            return
        }
        console.error('[대기방 채팅 신고 오류]', { uuid, roomId: room.id, name: error?.name ?? 'Error' })
        reject(callback, 'INTERNAL_ERROR', '요청을 처리하지 못했습니다.')
    }
}

function __setReportDepsForTests(next) {
    reportDeps = next
}

module.exports = {
    ROOM_CHAT_EVENTS,
    handleSubmitRoomChatMessage,
    handleReportRoomChatMessage,
    __setReportDepsForTests,
}
