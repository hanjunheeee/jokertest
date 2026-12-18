// 대기방 채팅 새로고침 기억 (탭 sessionStorage, 그 방·그 인스턴스·그 계정만)
// useMatchingRoomChatPanel이 씀, 서버는 들어온 뒤 말만 주고받음 — 새로고침 뒤는 여기서 다시 읽음
// roomChatMessages.js ROOM_CHAT_MAX_LINES(200)와 같음
const MAX_LINES = 200

const STORAGE_KEY = "mmc:matching:room-chat"

function storage() {
  try {
    return globalThis.window?.sessionStorage ?? null
  } catch {
    return null
  }
}

function isIdentity(identity) {
  const { roomId, roomInstanceId, bootEpoch, authUuid } = identity ?? {}
  return typeof roomId === "string" && roomId.length > 0
    && typeof roomInstanceId === "string" && roomInstanceId.length > 0
    && typeof bootEpoch === "string" && bootEpoch.length > 0
    && typeof authUuid === "string" && authUuid.length > 0
}

function identityMatches(saved, identity) {
  return saved?.roomId === identity.roomId
    && saved?.roomInstanceId === identity.roomInstanceId
    && saved?.bootEpoch === identity.bootEpoch
    && saved?.authUuid === identity.authUuid
}

function isStoredLine(line) {
  return line !== null && typeof line === "object"
    && typeof line.id === "string" && line.id.length > 0
    && typeof line.playerId === "string" && line.playerId.length > 0
    && typeof line.text === "string"
    && Number.isFinite(line.sentAt)
}

function trimLines(lines) {
  if (!Array.isArray(lines)) return []
  const trimmed = lines.filter(isStoredLine).slice(-MAX_LINES)
  return trimmed.map((line) => ({
    id: line.id,
    playerId: line.playerId,
    senderName: typeof line.senderName === "string" ? line.senderName : "",
    text: line.text,
    sentAt: line.sentAt,
    channel: line.channel === "DAY" ? "DAY" : "DAY",
  }))
}

export function loadMatchingRoomChat(identity) {
  if (!isIdentity(identity)) return null
  const store = storage()
  if (!store) return null
  try {
    const raw = store.getItem(STORAGE_KEY)
    if (!raw) return null
    const saved = JSON.parse(raw)
    if (!identityMatches(saved, identity)) return null
    return trimLines(saved.lines)
  } catch {
    return null
  }
}

// 기억 지우기 (방을 나갈 때, 같은 방에 다시 들어와 나간 사이 말이 빠진 옛 말이 되살아나지 않게)
export function clearMatchingRoomChat() {
  const store = storage()
  if (!store) return
  try {
    store.removeItem(STORAGE_KEY)
  } catch {
    // 막힌 저장소: 못 지움
  }
}

export function saveMatchingRoomChat(identity, lines) {
  if (!isIdentity(identity)) return
  const store = storage()
  if (!store) return
  try {
    store.setItem(STORAGE_KEY, JSON.stringify({
      ...identity,
      lines: trimLines(lines),
    }))
  } catch {
    // 저장 칸 꽉 참·막힘: 기억만 못 함
  }
}