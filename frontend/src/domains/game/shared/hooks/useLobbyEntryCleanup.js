// 로비 입장 정리 훅: 화면이 열릴 때 서버에 enter_lobby를 한 번 보내 남은 판·대기방 자리를 지우게 함
// 로비·방 목록·게임 모드·게임 설정 화면(PC·모바일)이 씀, 대기방·판·결과·코드 입력 화면은 안 씀 (거기 있는 사람을 지우면 안 돼서)
import { useEffect, useSyncExternalStore } from "react"
import { useLocation, useNavigate } from "react-router-dom"
import { getSocket, subscribeSocket } from "@/shared/socket/socketClient.js"
import { useInGameStore } from "@/domains/game/ingame/store/ingameStore.js"
import { useMatchingStore } from "@/domains/game/matching/store/matchingStore.js"
import { useAuthStore } from "@/domains/auth/store/auth.store"
import { enterLobby } from "@/domains/game/shared/socket/room.js"
import { showKickNotice } from "@/domains/game/matching/utils/kickNotice.js"

// 끊긴 동안 추방 안내를 받는 화면 (안내 창이 있는 방 목록만, 다른 화면에서 받아 두면 나중에 엉뚱하게 뜸)
const KICK_NOTICE_PATH = "/multiplay"

// 같은 판으로 되돌려 보내기는 이 시간 안에 한 번만 (판 화면이 판을 못 찾고 다시 방 목록으로 보낼 때 왔다 갔다 막기)
const REDIRECT_REPEAT_GUARD_MS = 10000
let lastRedirect = { gameId: null, at: 0 }

// 판 화면으로 보내도 되는지 (같은 판을 방금 보냈으면 안 보냄)
function canRedirectTo(gameId) {
  const now = Date.now()
  if (lastRedirect.gameId === gameId && now - lastRedirect.at < REDIRECT_REPEAT_GUARD_MS) return false
  lastRedirect = { gameId, at: now }
  return true
}

// 판 중 산 사람 답: 다른 판 정보가 남아 있으면 비우고 판 화면으로 (판 화면이 판 id 없이 스냅샷을 물어 내 판을 찾음)
function goBackToGame(navigate, gameId) {
  if (!canRedirectTo(gameId)) return
  const ingame = useInGameStore.getState()
  if (ingame.gameId && ingame.gameId !== gameId) ingame.clearGame()
  navigate("/ingame", { replace: true })
}

// 이 탭이 들고 있는 방 (방 id:회차, 방 밖이면 "") → 보낼 때와 답 올 때 비교
// 예: "room-1:inst-1" / ""
function heldRoom() {
  const matching = useMatchingStore.getState()
  if (!matching.roomId && !matching.isInRoom) return ""
  return `${matching.roomId ?? ""}:${matching.roomInstanceId ?? ""}`
}

// 정리 끝 답: 이 탭에 남은 방 정보도 비움 (서버에선 방에서 빠졌음, 대기방에서 뒤로 가기로 온 경우)
// 보낸 뒤 다른 방에 들어갔으면 안 비움 (답이 늦게 와 방금 들어간 방을 지우지 않게, sentRoom = 보낼 때 heldRoom)
function forgetRoom(sentRoom) {
  const now = heldRoom()
  if (now === "" || now !== sentRoom) return
  useMatchingStore.getState().clearRoom()
}

// 화면이 열릴 때·소켓이 바뀔 때만 한 번 보냄 (같은 화면에서 다시 보내면 그사이 누른 입장 요청을 지워서, navigate는 데이터 라우터라 안 바뀜)
// 답이 오기 전에 화면을 떠나면 답은 버림 (추방 안내도 → 서버가 안 지워서 다음 방 목록에 또 옴)
// 답: { ok, redirect:'INGAME'|null, gameId, kickNotice? } (밀린 옛 창이면 ok:false → 아무것도 안 함)
// 방 목록(/multiplay)에서는 { kickNotice: true }를 실어 보내고, 답에 추방 안내가 오면 "추방 안내" 창 글로 남기고 서버에 받았다고 알림
// 보낸 계정과 지금 계정이 다르면 안내를 안 받음
export function useLobbyEntryCleanup() {
  const navigate = useNavigate()
  // 방 목록 화면인지 (화면마다 이 훅을 따로 써서, 같은 화면에선 안 바뀜)
  const wantsKickNotice = useLocation().pathname === KICK_NOTICE_PATH
  const socket = useSyncExternalStore(subscribeSocket, getSocket, getSocket)

  useEffect(() => {
    if (!socket) return undefined
    let active = true
    const payload = wantsKickNotice ? { kickNotice: true } : {}
    const sentUuid = useAuthStore.getState().user?.uuid ?? null
    const sentRoom = heldRoom()
    enterLobby(socket, (reply) => {
      if (!active || reply?.ok !== true) return
      const sameAccount = sentUuid !== null && (useAuthStore.getState().user?.uuid ?? null) === sentUuid
      if (wantsKickNotice && reply.kickNotice && sameAccount) showKickNotice(reply.kickNotice, socket)
      // 판으로 가라는 답이면 서버가 아무것도 안 지웠음 → 방 정보도 안 비움 (판 id가 이상하면 옮기지도 않음)
      if (reply.redirect === "INGAME") {
        if (typeof reply.gameId === "string" && reply.gameId) goBackToGame(navigate, reply.gameId)
        return
      }
      forgetRoom(sentRoom)
    }, payload)
    return () => {
      active = false
    }
  }, [socket, navigate, wantsKickNotice])
}
