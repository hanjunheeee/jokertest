// 끊긴 동안 추방 안내: 서버가 방 확인(get_current_room)·방 목록 입장(enter_lobby) 답에 실은 kickNotice를 방 목록 안내 글(추방 안내)로 띄움
// hooks/room/useRoomCheck·shared/hooks/useLobbyEntryCleanup이 띄우고, 판 진행 사건 roomHandlers(room_kicked)가 "이미 띄움"으로 적음 (PC·모바일 같이 씀)
// 서버는 읽기만 해서 답을 잃어도 다음 확인에 또 옴 → 띄우면(이미 띄운 것도) kick_notice_seen { id }로 알려 서버가 지움
import { useMatchingStore } from "../store/matchingStore.js"
import { ROOM_MESSAGES } from "../constants/roomMessages.js"
import { sendKickNoticeSeen } from "../socket/room.js"

// 이미 띄운 추방 (방 회차:자리 번호) → 같은 추방을 두 번 안 띄움
// 브라우저 localStorage에도 적음 → 새로고침·새 탭에서도 안 겹침 (못 쓰면 이 탭 메모리만), 너무 많거나 오래되면 버림
const STORAGE_KEY = "mmc:matching:kick-notice-shown"
const SHOWN_LIMIT = 50
// 서버 기억(10분)보다 넉넉히
const SHOWN_KEEP_MS = 30 * 60 * 1000
let memory = []

const isText = (value) => typeof value === "string" && value.length > 0

function storage() {
  try {
    return globalThis.window?.localStorage ?? null
  } catch {
    return null
  }
}

// 띄운 기록 읽기 (저장소 + 메모리, 지난 것 뺌) → [{ key, at }]
function readShown(now) {
  let saved = []
  try {
    const parsed = JSON.parse(storage()?.getItem(STORAGE_KEY) ?? "[]")
    if (Array.isArray(parsed)) saved = parsed
  } catch { /* 깨진 값은 없던 것으로 */ }
  const byKey = new Map()
  for (const entry of [...saved, ...memory]) {
    if (!isText(entry?.key) || !Number.isFinite(entry.at) || now - entry.at >= SHOWN_KEEP_MS) continue
    if (!byKey.has(entry.key)) byKey.set(entry.key, entry)
  }
  return [...byKey.values()]
}

function writeShown(list) {
  memory = list
  try {
    storage()?.setItem(STORAGE_KEY, JSON.stringify(list))
  } catch { /* 저장소가 꽉 찼거나 막힘 → 메모리만 */ }
}

// 받은 값 확인 → { id, roomId, roomInstanceId, targetMembershipId } 또는 null (모양이 틀리면 안 띄움)
// 예: readKickNotice({ id: "n1", roomId: "r1", roomInstanceId: "i1", targetMembershipId: "m-3", … }) → { id: "n1", roomId: "r1", roomInstanceId: "i1", targetMembershipId: "m-3" }
export function readKickNotice(raw) {
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) return null
  if (!isText(raw.roomId) || !isText(raw.roomInstanceId)) return null
  return {
    id: isText(raw.id) ? raw.id : null,
    roomId: raw.roomId,
    roomInstanceId: raw.roomInstanceId,
    targetMembershipId: isText(raw.targetMembershipId) ? raw.targetMembershipId : null,
  }
}

const keyOf = (notice) => `${notice.roomInstanceId}:${notice.targetMembershipId ?? ""}`

// 띄웠다고 적기 (true = 처음, false = 이미 띄운 추방)
function remember(notice) {
  const now = Date.now()
  const key = keyOf(notice)
  const list = readShown(now)
  if (list.some((entry) => entry.key === key)) return false
  list.push({ key, at: now })
  writeShown(list.slice(-SHOWN_LIMIT))
  return true
}

// room_kicked를 받아 안내를 띄움 → 같은 추방이 방 확인 답으로 또 와도 안 띄우게 적어 둠
export function markKickNoticeShown(payload) {
  const notice = readKickNotice(payload)
  if (notice) remember(notice)
}

// 서버가 준 추방 안내를 방 목록 안내 글로 (처음일 때만) → 띄웠으면 true
// socket을 주면 서버에 받았다고 알림 (이미 띄운 추방이어도 → 앞서 알림을 잃었어도 서버 기억이 지워짐)
export function showKickNotice(raw, socket = null) {
  const notice = readKickNotice(raw)
  if (!notice) return false
  const first = remember(notice)
  if (first) useMatchingStore.getState().setMatchingLobbyNotice(ROOM_MESSAGES.ROOM_KICKED)
  if (socket && notice.id) {
    try { sendKickNoticeSeen(socket, notice.id) } catch { /* 못 보내면 다음 확인에 또 오고, 같은 추방은 위 기록으로 안 겹침 */ }
  }
  return first
}

// 대기방 방 확인 답 받기: 방 없음 + 추방 안내면 안내 글로 (같은 추방이면 글은 한 번만) → 추방된 답이면 true
// sameAccount = 보낸 계정 그대로인지 (로그아웃·다른 계정이면 안 받음), socket = 받았다고 알릴 소켓
// 예: acceptRoomCheckKickNotice({ ok: true, room: null, kickNotice: { roomId: "r1", roomInstanceId: "i1" } }, true) → true
export function acceptRoomCheckKickNotice(response, sameAccount, socket = null) {
  if (!sameAccount || response?.ok !== true || response.room) return false
  if (!readKickNotice(response.kickNotice)) return false
  showKickNotice(response.kickNotice, socket)
  return true
}

// 시험용: 띄운 기록 비우기
export function __resetKickNoticeMemoryForTests() {
  memory = []
  try {
    storage()?.removeItem(STORAGE_KEY)
  } catch { /* 없음 */ }
}
