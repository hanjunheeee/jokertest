// 대기방 채팅 클로즈업 여닫기 + 같은 방 사람끼리 말 주고받기 + 남의 말 신고 창
// PC·모바일 대기방 페이지가 씀, 소켓은 socket/chat.js (서버 backend/socket/matchmaking/room/chat.js), 새로고침 뒤 말은 matchingRoomChatMemory(탭 저장소)
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react"
import { getSocket, subscribeSocket } from "@/shared/socket/socketClient.js"
import { useAuthStore } from "@/domains/auth/store/auth.store.js"
import {
  CHAT_OFFLINE_MESSAGE,
  isBrowserOffline,
  isSilentChatSendSanitizeCode,
  mapJokerChatSanitizeCodeToMessage,
  sanitizeJokerChatText,
} from "@/domains/game/ingame/utils/chatText.js"
import { ACTION_DISCONNECTED_TEXT } from "@/domains/game/ingame/constants/actions/ingameActionPanel.js"
import { useReportDialog } from "@/domains/report/hooks/useReportDialog.js"
import { ROOM_REPORT_COPY } from "@/domains/report/constants/reportCopy.js"
import { useMatchingStore } from "../store/matchingStore.js"
import {
  MATCHING_CHAT_CLOSEUP_SEND_BTN_SHIFT_CLASS,
  MATCHING_CHAT_REPORT_BTN_CLASS,
  MATCHING_CHAT_REPORT_INLINE_WRAP_CLASS,
  MATCHING_CHAT_REPORT_QUOTE_TRIM_CLASS,
} from "../constants/matchingChatAssets.js"
import { onRoomChat, sendRoomChat, sendRoomChatReport } from "../socket/chat.js"
import { clearMatchingRoomChat, loadMatchingRoomChat, saveMatchingRoomChat } from "../utils/matchingRoomChatMemory.js"
import { appendRoomChatLine, roomChatSendErrorMessage, toRoomChatLine } from "../utils/roomChatMessages.js"

const NO_ANSWER_MESSAGE = "요청이 응답하지 않습니다. 다시 시도해주세요."
const IDLE = { status: null, error: null }

// 신고 거절 → 신고 창이 읽는 오류 (code로 안내 글을 고름)
const reportError = (code) => Object.assign(new Error(code ?? "REPORT_FAILED"), { code })

export function useMatchingRoomChatPanel() {
  const isInRoom = useMatchingStore((s) => s.isInRoom)
  const roomId = useMatchingStore((s) => s.roomId)
  const roomInstanceId = useMatchingStore((s) => s.roomInstanceId)
  const bootEpoch = useMatchingStore((s) => s.bootEpoch)
  const myUuid = useAuthStore((s) => s.user?.uuid ?? null)
  const socket = useSyncExternalStore(subscribeSocket, getSocket, getSocket)

  const [closeupOpen, setCloseupOpen] = useState(false)
  const [draft, setDraft] = useState("")
  // 줄은 방 id와 같이 둠 → 방이 바뀌면 옛 방 줄은 안 보임
  const [chat, setChat] = useState({ roomId: null, lines: [] })
  const [sendState, setSendState] = useState(IDLE)
  // 신고 창이 연 말 (방 id·메시지 id)
  const [reportTarget, setReportTarget] = useState(null)
  const sendingRef = useRef(false)

  const addLine = useCallback((lineRoomId, line) => {
    setChat((prev) => ({
      roomId: lineRoomId,
      lines: appendRoomChatLine(prev.roomId === lineRoomId ? prev.lines : [], line),
    }))
  }, [])

  useEffect(() => {
    if (!isInRoom) setCloseupOpen(false)
  }, [isInRoom])

  // 방에 있다가 나가면(뒤로·추방·방 삭제) 탭 저장소 말도 지움 (다시 들어오면 나간 사이 말이 빠진 옛 말이 되살아났음, 2026-12-17)
  // 처음 그릴 때부터 방 밖(새로고침 직후 방 확인 전)은 나감이 아님 → 안 지움
  const wasInRoomRef = useRef(isInRoom)
  useEffect(() => {
    if (wasInRoomRef.current && !isInRoom) clearMatchingRoomChat()
    wasInRoomRef.current = isInRoom
  }, [isInRoom])

  // 방·인스턴스가 바뀌면 창·입력·목록 새로 (같은 방이면 탭 저장소에서 채팅 다시 읽음)
  useEffect(() => {
    setCloseupOpen(false)
    setDraft("")
    setSendState(IDLE)
    sendingRef.current = false
    if (!isInRoom || !roomId || !roomInstanceId || !bootEpoch || !myUuid) {
      setChat({ roomId: null, lines: [] })
      return
    }
    const restored = loadMatchingRoomChat({
      roomId,
      roomInstanceId,
      bootEpoch,
      authUuid: myUuid,
    })
    setChat({ roomId, lines: restored ?? [] })
  }, [roomId, roomInstanceId, bootEpoch, myUuid, isInRoom])

  // 이 방 채팅을 탭 저장소에 둠 (새로고침해도 이어 보기)
  const chatLines = chat.roomId === roomId ? chat.lines : []
  useEffect(() => {
    if (!isInRoom || !roomId || chat.roomId !== roomId) return
    if (!roomInstanceId || !bootEpoch || !myUuid) return
    saveMatchingRoomChat(
      { roomId, roomInstanceId, bootEpoch, authUuid: myUuid },
      chatLines,
    )
  }, [isInRoom, roomId, roomInstanceId, bootEpoch, myUuid, chat.roomId, chatLines])

  // 받기: 지금 방 말만 (옛 방·다른 방 알림은 버림)
  useEffect(() => {
    if (!socket) return undefined
    return onRoomChat(socket, (payload) => {
      const currentRoomId = useMatchingStore.getState().roomId
      if (!currentRoomId || payload?.roomId !== currentRoomId) return
      addLine(currentRoomId, toRoomChatLine(payload))
    })
  }, [socket, addLine])

  const toggleCloseup = useCallback(() => {
    if (!isInRoom) return
    setCloseupOpen((prev) => !prev)
  }, [isInRoom])

  const closeCloseup = useCallback(() => setCloseupOpen(false), [])

  // 고쳐 쓰면 지난 실패 글 지움
  const onDraftChange = useCallback((value) => {
    setDraft(value)
    setSendState((prev) => (prev.error ? IDLE : prev))
  }, [])

  // 보내기: 글 검사(인게임 채팅 규칙) → 서버 답 오면 내 줄 붙이고 입력 비움, 거절·끊김이면 글 (입력은 그대로)
  const onSend = useCallback(() => {
    if (sendingRef.current || !roomId) return

    const sanitized = sanitizeJokerChatText(draft)
    if (!sanitized.ok) {
      if (!isSilentChatSendSanitizeCode(sanitized.code)) {
        setSendState({ status: null, error: mapJokerChatSanitizeCodeToMessage(sanitized.code) })
      }
      return
    }
    if (isBrowserOffline()) {
      setSendState({ status: null, error: CHAT_OFFLINE_MESSAGE })
      return
    }
    // 소켓 끊김(같은 계정 새 탭에 밀림·서버 끊김): 조용히 막으면 눌러도 아무 일 없어 보임 → 판 행동 단추와 같은 끊김 글
    const requestSocket = getSocket()
    if (!requestSocket?.connected) {
      setSendState({ status: null, error: ACTION_DISCONNECTED_TEXT })
      return
    }

    const requestRoomId = roomId
    const sentDraft = draft
    // 답 올 때 방이 바뀌었으면 옛 답이라 버림
    const isStale = () => useMatchingStore.getState().roomId !== requestRoomId
    sendingRef.current = true
    setSendState({ status: "sending", error: null })
    sendRoomChat(requestSocket, { roomId: requestRoomId, text: sanitized.text })
      .then((reply) => {
        if (isStale()) return
        if (!reply?.ok) {
          setSendState({ status: null, error: roomChatSendErrorMessage(reply?.code) })
          return
        }
        addLine(requestRoomId, toRoomChatLine(reply.message))
        setDraft((current) => (current === sentDraft ? "" : current))
        setSendState(IDLE)
      })
      .catch(() => {
        if (!isStale()) setSendState({ status: null, error: NO_ANSWER_MESSAGE })
      })
      .finally(() => {
        sendingRef.current = false
      })
  }, [draft, roomId, addLine])

  // 신고 보내기 (신고 창 send가 부름): 대상은 서버가 그 말로 정함, 여기선 방·메시지 id만
  const submitReport = async ({ reasonCode, memo }) => {
    const requestSocket = getSocket()
    if (!requestSocket?.connected || !reportTarget) throw reportError(null)
    let reply
    try {
      reply = await sendRoomChatReport(requestSocket, {
        roomId: reportTarget.roomId,
        messageId: reportTarget.messageId,
        reasonCode,
        ...(memo ? { memo } : {}),
      })
    } catch {
      throw reportError(null)
    }
    if (!reply?.ok) throw reportError(reply?.code ?? null)
    return reply
  }
  // 신고됨 표시는 방·대상마다 (서버도 같은 방 같은 대상 한 번), 창 글은 "판" 대신 "방"
  const report = useReportDialog({ gameId: roomId, selfUuid: myUuid, submit: submitReport, copy: ROOM_REPORT_COPY })
  // 방이 바뀌면 옛 방 말 신고 창은 닫음
  if (report.isOpen && reportTarget?.roomId !== roomId) report.close()

  // 남의 말풍선 "신고": 채팅 창은 닫고 신고 창을 엶 (신고 창이 채팅 창 아래 층이라)
  const onReportMessage = (message) => {
    if (!roomId || !message?.id) return
    setReportTarget({ roomId, messageId: message.id })
    setCloseupOpen(false)
    report.open({ uuid: message.playerId, nickname: message.senderName })
  }

  // 줄마다 신고 상태: 남의 말이면 ready(신고 가능)/done(이 방에서 그 사람 신고함), 내 말은 null
  const lines = chatLines
  const messages = lines.map((line) => {
    if (!report.canReport(line.playerId)) return { ...line, reportState: null }
    return { ...line, reportState: report.isReported(line.playerId) ? "done" : "ready" }
  })

  const closeupProps = {
    open: closeupOpen,
    onClose: closeCloseup,
    draft,
    messages,
    onDraftChange,
    onSend,
    onReportMessage,
    status: sendState.status,
    error: sendState.error,
    truncateDraftOnInput: false,
    showEmbeddedPhaseTimer: false,
    sendBtnShiftClass: MATCHING_CHAT_CLOSEUP_SEND_BTN_SHIFT_CLASS,
    reportButtonClassName: MATCHING_CHAT_REPORT_BTN_CLASS,
    reportInlineWrapClassName: MATCHING_CHAT_REPORT_INLINE_WRAP_CLASS,
    reportQuoteTrimClassName: MATCHING_CHAT_REPORT_QUOTE_TRIM_CLASS,
  }

  return {
    chatAvailable: isInRoom,
    closeupOpen,
    toggleCloseup,
    closeupProps,
    report,
  }
}
