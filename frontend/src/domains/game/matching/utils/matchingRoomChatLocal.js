// 대기방 채팅: 내가 보낸 말만 기기(localStorage)에 보관 (방·인스턴스·부팅 단위)
const STORAGE_PREFIX = "joker:matching-room-chat:v1"
const MAX_MESSAGES = 200

function storage() {
  try {
    if (typeof localStorage === "undefined") return null
    return localStorage
  } catch {
    return null
  }
}

export function matchingRoomChatStorageKey({ roomId, roomInstanceId, bootEpoch }) {
  if (typeof roomId !== "string" || roomId.length === 0) return null
  const inst = typeof roomInstanceId === "string" && roomInstanceId.length > 0 ? roomInstanceId : "_"
  const boot = typeof bootEpoch === "string" && bootEpoch.length > 0 ? bootEpoch : "_"
  return `${STORAGE_PREFIX}:${roomId}:${inst}:${boot}`
}

function normalizeMessage(raw) {
  if (raw === null || typeof raw !== "object") return null
  const id = typeof raw.id === "string" && raw.id.length > 0 ? raw.id : null
  const playerId = typeof raw.playerId === "string" && raw.playerId.length > 0 ? raw.playerId : null
  const senderName = typeof raw.senderName === "string" ? raw.senderName : ""
  const text = typeof raw.text === "string" ? raw.text : ""
  const sentAt = Number(raw.sentAt)
  if (!id || !playerId || text.length === 0 || !Number.isFinite(sentAt)) return null
  return {
    id,
    playerId,
    senderName,
    text,
    sentAt,
    channel: "DAY",
  }
}

export function loadMatchingRoomChatMessages(key) {
  if (key === null) return []
  const store = storage()
  if (!store) return []
  try {
    const raw = store.getItem(key)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.map(normalizeMessage).filter(Boolean)
  } catch {
    return []
  }
}

export function saveMatchingRoomChatMessages(key, messages) {
  if (key === null) return
  const store = storage()
  if (!store) return
  const trimmed = messages.slice(-MAX_MESSAGES)
  try {
    store.setItem(key, JSON.stringify(trimmed))
  } catch {
    // quota 등 — 조용히 무시 (이번 세션 state만 유지)
  }
}

export function createMatchingRoomChatMessage({ playerId, senderName, text, sentAt = Date.now() }) {
  const trimmed = typeof text === "string" ? text.trim() : ""
  if (typeof playerId !== "string" || playerId.length === 0 || trimmed.length === 0) return null
  const id = typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `local-${sentAt}-${Math.random().toString(36).slice(2, 10)}`
  return normalizeMessage({ id, playerId, senderName, text: trimmed, sentAt, channel: "DAY" })
}

export function appendMatchingRoomChatMessage(key, previous, message) {
  if (!message) return previous
  const next = [...previous, message]
  saveMatchingRoomChatMessages(key, next)
  return next
}