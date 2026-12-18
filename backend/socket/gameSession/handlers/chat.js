// 채팅 핸들러 파일
// 조커 채팅 · 낮·죽은 사람 채팅 (지도 13), 이모티콘은 handlers/emoji.js, register가 등록·시험은 gameSession.js로 바로 부름
// 채팅은 받을 소켓·id 먼저 정하고 commit (확정 전 실패면 아무것도 안 바뀜)
const { randomUUID } = require('node:crypto')
const gameSessionCore = require('../../../game-core/gameSession')
const { attempt } = require('../../common/isolate')
const { labeledResponder } = require('../../common/replies')
const {
    JOKER_INTERNAL_CODES,
    CHAT_INTERNAL_CODES,
    CHAT_NON_PUBLIC_CODES,
    CHAT_EVENT_BY_CHANNEL,
} = require('../core/constants')
const {
    pickGameText,
    acceptRequest,
    acceptCoreResult,
    prepareLogs,
    commitLogs,
    internalFailure,
} = require('../core/requests')
const {
    resolveChatRecipientSockets,
    resolveJokerTeammateSockets,
    emitToEachEligible,
} = require('../delivery/broadcast')
// 운영: 판 채팅 보관(신고 증거, 원문) · 금지어 가리기(보내는 글만)
const chatBuffer = require('../../../services/ops/chatBuffer')
const bannedWords = require('../../../services/ops/bannedWords')
// 운영: 채팅 기록 30일 보관 (Node 메모리에 모았다가 1초마다 DB)
const chatLogWriter = require('../../../services/ops/chatLogWriter')

// 확정된 채팅 원문 보관 (실패해도 채팅 전송은 계속)
function keepForEvidence(gameId, entry) {
    attempt(() => chatBuffer.recordGameChatMessage(gameId, entry))
}

// 확정된 채팅 30일 기록에 넣기 (모아 두기만, 실패해도 채팅 전송은 계속), 판·방·몇 일째·단계는 판에서
function keepChatLog(session, messageId, entry) {
    attempt(() => chatLogWriter.enqueueChatLog({
        scope: 'GAME',
        gameId: session?.id,
        roomId: session?.roomId,
        roomCode: session?.roomCode,
        dayIndex: session?.dayIndex,
        phase: session?.phase,
        ...entry,
        messageId,
    }))
}

// 금지어 가린 글 (가리다 던지면 원문 그대로)
function maskedText(text) {
    const masked = attempt(() => bannedWords.maskBannedWords(text))
    return masked.threw ? text : masked.value
}

// 조커 채팅 ack
const respondJokerChat = labeledResponder('[조커 채팅 오류]')

// 조커 채팅(밤에 같은 역할끼리): 받을 소켓·id 정하고 확정한 뒤 하나씩 보냄 (지도 13)
function handleSubmitJokerChatMessage(io, socket, uuid, payload, callback, deps = {}) {
    // 시험이 prepare·commit·받는 소켓·id 함수를 바꿔 끼움
    const prepare = deps.prepare ?? gameSessionCore.prepareJokerChatMessage
    const commit = deps.commit ?? gameSessionCore.commitJokerChatMessage
    const resolveTeammateSockets = deps.resolveTeammateSockets ?? resolveJokerTeammateSockets
    const idFn = deps.idFn ?? randomUUID
    const label = '[조커 채팅 오류]'

    // callback 없으면 처리 안 함 (답할 곳 없음)
    if (typeof callback !== 'function') return
    // ack: 판 id는 prepare 뒤에만 로그에 찍음 (요청 값은 못 믿음)
    const ack = (body, gameId) => respondJokerChat(uuid, gameId, callback, body)
    // 지금 소켓·요청 모양 (지도 13-②)
    const fields = acceptRequest(ack, uuid, socket, payload, pickGameText)
    if (!fields) return
    const { gameId, text } = fields

    // prepare: 검사만, 아직 기록 안 함 (내부 사정 코드는 INTERNAL_ERROR로 숨김)
    const prepared = acceptCoreResult(ack, () => prepare(uuid, gameId, text),
        prepareLogs(label, uuid, JOKER_INTERNAL_CODES))
    if (!prepared) return

    // 여기부터 ack·실패 로그엔 prepare가 찾은 진짜 판 id
    const ackInSession = (body) => ack(body, prepared.session.id)
    const failInternally = internalFailure(label, uuid, prepared.session.id, ackInSession)

    // 받을 같은 역할 소켓 모으기, 던지면 확정 전이라 내부 오류로 끝
    const teammates = attempt(() => resolveTeammateSockets(
        io,
        prepared.session,
        prepared.channel ?? gameSessionCore.CHAT_CHANNELS.JOKER,
    ))
    if (teammates.threw) {
        failInternally('RECIPIENT_RESOLVE_ERROR')
        return
    }
    const teammateSockets = teammates.value

    // 받는 사람 목록에 보낸 사람이 없으면 계산이 꼬인 것 (지도 13-⑦)
    if (!teammateSockets.some((s) => s === socket)) {
        failInternally('SENDER_NOT_IN_RECIPIENTS')
        return
    }

    // 메시지 id 만들기, 던지거나 빈 값이면 확정 전에 내부 오류
    const generated = attempt(() => idFn())
    if (generated.threw) {
        failInternally('ID_GENERATION_ERROR')
        return
    }
    const rawMessageId = generated.value
    if (typeof rawMessageId !== 'string' || rawMessageId.trim().length === 0) {
        failInternally('INVALID_MESSAGE_ID')
        return
    }
    const messageId = rawMessageId.trim()

    // 여기부터 진짜 바뀜: 보낸 시각 기록 (다음 채팅 간격 기준)
    const committed = acceptCoreResult(ackInSession, () => commit(prepared.session, uuid, prepared.sentAt),
        commitLogs(label, uuid, prepared.session.id))
    if (!committed) return

    // 원문 보관 (같은 직업 밤 채팅, 채널 = 직업) + 30일 기록
    const kept = {
        channel: prepared.channel ?? gameSessionCore.CHAT_CHANNELS.JOKER,
        senderUuid: prepared.actorUuid,
        nickname: prepared.session.players?.get?.(prepared.actorUuid)?.nickname ?? null,
        text: prepared.sanitizedText,
        sentAt: prepared.sentAt,
    }
    keepForEvidence(prepared.session.id, kept)
    keepChatLog(prepared.session, messageId, kept)
    const outboundText = maskedText(prepared.sanitizedText)

    // 답 먼저, 그다음 소켓마다 보내기 직전 자격 다시 보고 하나씩
    ackInSession({ ok: true })

    emitToEachEligible(prepared.session, teammateSockets, label, { uuid: prepared.actorUuid, gameId: prepared.session.id },
        (teammateSocket) => teammateSocket.emit('joker_chat_message', {
            gameId: prepared.session.id,
            senderUuid: prepared.actorUuid,
            text: outboundText,
            messageId,
            sentAt: prepared.sentAt,
        }))
}

// 낮 채팅 ack
const respondGameChat = labeledResponder('[게임 채팅 오류]')

// 낮 채팅(낮·재판, 산 사람) · 죽은 사람 채팅(언제나, 죽은 사람끼리): 받을 사람 정하고 확정한 뒤 소켓마다 하나씩 보냄
function handleSubmitGameChatMessage(io, socket, uuid, payload, callback, deps = {}) {
    // 시험이 prepare·commit·받는 소켓·id 함수를 바꿔 끼움 (id는 prepare가 만듦)
    const prepare = deps.prepare ?? gameSessionCore.prepareGameChatMessage
    const commit = deps.commit ?? gameSessionCore.commitGameChatMessage
    const resolveRecipientSockets = deps.resolveRecipientSockets ?? resolveChatRecipientSockets
    const idFn = deps.idFn ?? randomUUID

    // callback 없으면 처리 안 함 (답할 곳 없음)
    if (typeof callback !== 'function') return
    // ack: 판 id는 prepare 뒤에만 로그에 찍음 (요청 값은 못 믿음)
    const ack = (body, gameId) => respondGameChat(uuid, gameId, callback, body)
    // 지금 소켓·요청 모양 (지도 13-②)
    const fields = acceptRequest(ack, uuid, socket, payload, pickGameText)
    if (!fields) return
    const { gameId, text } = fields
    const label = '[게임 채팅 오류]'

    // prepare: 검사 + 메시지·id 만들기, 아직 기록 안 함
    const prepared = acceptCoreResult(ack, () => prepare(uuid, gameId, text, { idFn }),
        prepareLogs(label, uuid, CHAT_INTERNAL_CODES))
    if (!prepared) return

    // 여기부터 ack·실패 로그엔 prepare가 찾은 진짜 판 id
    const ackInSession = (body) => ack(body, prepared.session.id)
    const failInternally = internalFailure(label, uuid, prepared.session.id, ackInSession)

    // 받을 소켓 모으기, 던지면 확정 전이라 내부 오류로 끝
    const recipients = attempt(() => resolveRecipientSockets(io, prepared.session, prepared.channel))
    if (recipients.threw) {
        failInternally('RECIPIENT_RESOLVE_ERROR')
        return
    }
    const recipientSockets = recipients.value

    // 받는 사람 목록에 보낸 사람이 없으면 계산이 꼬인 것 (지도 13-⑦)
    if (!recipientSockets.some((s) => s === socket)) {
        failInternally('SENDER_NOT_IN_RECIPIENTS')
        return
    }

    // 채널에 맞는 이벤트 이름, 모르는 채널이면 확정 전에 내부 오류
    const eventName = CHAT_EVENT_BY_CHANNEL[prepared.channel]
    if (typeof eventName !== 'string') {
        failInternally('INVALID_CHAT_CHANNEL')
        return
    }

    // 끝난 판만 그대로 알려 주고 나머지 commit 실패는 내부 사정
    const committed = acceptCoreResult(ackInSession, () => commit(prepared),
        commitLogs(label, uuid, prepared.session.id, CHAT_NON_PUBLIC_CODES))
    if (!committed) return

    // 확정 결과에 메시지가 없으면 방송 없이 내부 오류
    const outbound = committed.message
    if (typeof outbound !== 'object' || outbound === null) {
        failInternally('INVALID_CHAT_MESSAGE')
        return
    }

    // 원문 보관 (낮·재판·죽은 사람 채팅, 채널 그대로) + 30일 기록 (몇 일째는 메시지 값)
    const kept = {
        channel: prepared.channel,
        senderUuid: outbound.senderUuid,
        nickname: outbound.nickname,
        text: outbound.text,
        sentAt: outbound.sentAt,
    }
    keepForEvidence(outbound.gameId, kept)
    keepChatLog(prepared.session, outbound.messageId, { ...kept, gameId: outbound.gameId, dayIndex: outbound.dayIndex })
    const outboundText = maskedText(outbound.text)

    // 답 먼저, 그다음 소켓마다 보내기 직전 자격 다시 보고 하나씩
    ackInSession({ ok: true })

    emitToEachEligible(prepared.session, recipientSockets, label, { uuid: outbound.senderUuid, gameId: outbound.gameId },
        (recipientSocket) => recipientSocket.emit(eventName, {
            gameId: outbound.gameId,
            messageId: outbound.messageId,
            senderUuid: outbound.senderUuid,
            nickname: outbound.nickname,
            text: outboundText,
            sentAt: outbound.sentAt,
            dayIndex: outbound.dayIndex,
        }))
}

module.exports = {
    handleSubmitJokerChatMessage,
    handleSubmitGameChatMessage,
}
