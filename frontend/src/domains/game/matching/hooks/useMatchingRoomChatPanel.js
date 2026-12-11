// 대기방 채팅 클로즈업 여닫기 + 내가 보낸 말 목록(기기 저장, 방 단위)
// 소켓·타인 수신은 이후 연동 — 지금은 보낸 말만 localStorage에 쌓아 PC·모바일이 같이 봄
import { useCallback, useEffect, useMemo, useState } from "react"
import { useAuthStore } from "@/domains/auth/store/auth.store.js"
import { useMatchingStore } from "../store/matchingStore.js"
import { MATCHING_CHAT_CLOSEUP_SEND_BTN_SHIFT_CLASS } from "../constants/matchingChatAssets.js"
import {
  appendMatchingRoomChatMessage,
  createMatchingRoomChatMessage,
  loadMatchingRoomChatMessages,
  matchingRoomChatStorageKey,
} from "../utils/matchingRoomChatLocal.js"

export function useMatchingRoomChatPanel() {
  const isInRoom = useMatchingStore((s) => s.isInRoom)
  const roomId = useMatchingStore((s) => s.roomId)
  const roomInstanceId = useMatchingStore((s) => s.roomInstanceId)
  const bootEpoch = useMatchingStore((s) => s.bootEpoch)
  const myUuid = useAuthStore((s) => s.user?.uuid ?? null)
  const myNickname = useAuthStore((s) => s.user?.nickname ?? "")

  const [closeupOpen, setCloseupOpen] = useState(false)
  const [draft, setDraft] = useState("")
  const [messages, setMessages] = useState([])

  const storageKey = useMemo(
    () => matchingRoomChatStorageKey({ roomId, roomInstanceId, bootEpoch }),
    [roomId, roomInstanceId, bootEpoch],
  )

  useEffect(() => {
    if (!isInRoom) setCloseupOpen(false)
  }, [isInRoom])

  useEffect(() => {
    setCloseupOpen(false)
    setDraft("")
    if (!storageKey) {
      setMessages([])
      return
    }
    setMessages(loadMatchingRoomChatMessages(storageKey))
  }, [storageKey])

  const toggleCloseup = useCallback(() => {
    if (!isInRoom) return
    setCloseupOpen((prev) => !prev)
  }, [isInRoom])

  const closeCloseup = useCallback(() => setCloseupOpen(false), [])

  const onSend = useCallback(() => {
    const text = typeof draft === "string" ? draft.trim() : ""
    if (text.length === 0) return
    if (!storageKey || !myUuid) return

    const message = createMatchingRoomChatMessage({
      playerId: myUuid,
      senderName: myNickname || "나",
      text,
    })
    if (!message) return

    setMessages((prev) => appendMatchingRoomChatMessage(storageKey, prev, message))
    setDraft("")
    // TODO: 대기방 채팅 전송 소켓 연동
  }, [draft, storageKey, myUuid, myNickname])

  const closeupProps = useMemo(() => ({
    open: closeupOpen,
    onClose: closeCloseup,
    draft,
    messages,
    onDraftChange: setDraft,
    onSend,
    status: null,
    error: null,
    truncateDraftOnInput: false,
    showEmbeddedPhaseTimer: false,
    sendBtnShiftClass: MATCHING_CHAT_CLOSEUP_SEND_BTN_SHIFT_CLASS,
  }), [closeupOpen, closeCloseup, draft, messages, onSend])

  return {
    chatAvailable: isInRoom,
    closeupOpen,
    toggleCloseup,
    closeupProps,
  }
}