// 자동 매칭 줄 파일
// 자동 매칭 줄 서기 + 줄에서 빠지기 (지도 10)
// matchmaking.js가 join_matchmaking·leave_matchmaking에 붙임, 지금은 스위치 꺼져 있음
const kickReceiptStore = require('../../kickReceiptStore')
const crypto = require('crypto')
const { rejectIfInGame, rejectIfDeserted, emitRoomJoinFailed } = require('./guards')
const { isRandomMatchEnabled, getMinPlayers, getSupportedRoomSizes } = require('../core/config')
const { playerRoom, matchmakingQueue, gameRooms } = require('../core/state')
const { getAdmissionAttempt } = require('../admission/attempts')
const { getGeneration, acquireRoomTransition, releaseRoomTransition } = require('./transition')
const { deps } = require('../core/deps')
const { generateRoomCode } = require('../../../utils/roomCode')
const { INIT_SETTINGS_VERSION } = require('../settings/receipts')
const { buildRoomPayload } = require('../room/view')
const { ROLE_COMPOSITION_MODES, getRecommendedRoleCounts } = require('../../../game-core/core/rules/roleComposition')
const cluster = require('../../../cluster')
const { forgetKickNotice } = require('../room/kickNotice')

// 빠른 매칭 줄은 Node마다 따로라 Node 여러 개(REDIS_URL 있음)면 끔, 켜 놨으면 처음 한 번 경고 (MN-028)
let clusterWarned = false
function isRandomMatchAllowed() {
    if (!isRandomMatchEnabled()) return false
    if (!cluster.isEnabled()) return true
    if (!clusterWarned) {
        clusterWarned = true
        console.warn('[빠른 매칭] Node 여러 개에서는 줄이 Node마다 쪼개져서 끔 (RANDOM_MATCH_ENABLED 무시)')
    }
    return false
}

// 계정 읽는 동안 도착한 취소를 기억하는 표 (줄에 아직 안 들어가 지울 게 없어서 따로 둠)
const pendingJoins = new Map()

// 자동 매칭 줄 서기, 인원 차면 방 만들어 넣음 (게임 중·탈주 대기 중·방 안이면 거절)
async function handleJoinMatchmaking(io, socket, uuid) {
    // 게임 중이면 스위치보다 먼저 거절 (지도 10-①)
    if (rejectIfInGame(uuid, ({ code, message, gameId }) =>
        emitRoomJoinFailed(socket, code, message, { gameId })
    )) return
    // 탈주 대기 시간 중이면 남은 시간 알려 주고 거절
    if (rejectIfDeserted(uuid, ({ code, message, ...details }) =>
        emitRoomJoinFailed(socket, code, message, details)
    )) return

    // 스위치 꺼졌으면 조용히 무시 말고 꺼짐 알림 (화면 막힘만 믿지 않음, 지도 10-②)
    if (!isRandomMatchAllowed()) {
        socket.emit('matchmaking_disabled', { message: '현재 빠른 매칭은 지원하지 않습니다.' })
        return
    }

    // 이미 방에 있거나 초대 입장 중이면 말없이 무시
    if (playerRoom.has(uuid)) return
    if (getAdmissionAttempt(uuid)) return

    // 세대 번호 기억, 계정 읽는 동안만 처리 중 토큰 꽂음
    const generationAtRequest = getGeneration(uuid)
    const transitionToken = acquireRoomTransition(uuid)
    if (transitionToken === null) return

    const pendingJoin = { cancelled: false }
    pendingJoins.set(uuid, pendingJoin)
    let user
    try {
        user = await deps.userRepository.findByUuid(uuid)
    } finally {
        releaseRoomTransition(uuid, transitionToken)
        if (pendingJoins.get(uuid) === pendingJoin) pendingJoins.delete(uuid)
    }
    // 기다리는 사이 취소가 왔으면 줄에 안 넣음
    if (pendingJoin.cancelled) return
    // 기다린 사이 판 끝 정리됐거나 방·초대 입장이 생겼으면 줄에 안 넣음
    if (!user) return
    if (getGeneration(uuid) !== generationAtRequest) return
    if (playerRoom.has(uuid) || getAdmissionAttempt(uuid)) return

    // 줄에 넣고 순번 알림
    matchmakingQueue.set(uuid, { uuid, nickname: user.nickname, socketId: socket.id, generation: generationAtRequest })
    socket.emit('matchmaking_queued', { position: matchmakingQueue.size })

    // 최소 인원 안 되면 더 기다림
    if (matchmakingQueue.size < getMinPlayers()) return

    // 판 끝 정리 전에 줄 선 사람은 뺌, 남은 수로 들어가는 가장 큰 방 크기 고름
    const queuedPlayers = [...matchmakingQueue.values()].filter(
        (entry) => getGeneration(entry.uuid) === entry.generation
    )
    const roomSize = getSupportedRoomSizes().find((size) => queuedPlayers.length >= size)
    if (!roomSize) return

    openMatchedRoom(io, queuedPlayers, roomSize)
}

// 인원 찬 줄로 방 만들기: 줄에서 빼기 → 방 등록 → 채널 넣고 match_found 알림
function openMatchedRoom(io, queuedPlayers, roomSize) {
    // 여기부터 진짜 바뀜: 먼저 선 사람부터 줄에서 빼고 방 만들어 등록, 첫 사람이 방장
    const players = queuedPlayers.slice(0, roomSize)
    players.forEach((player) => matchmakingQueue.delete(player.uuid))

    const roomId     = crypto.randomUUID()
    const roomCode   = generateRoomCode()
    const hostUuid   = players[0].uuid
    const playersMap = new Map(players.map((p) => [p.uuid, {
        uuid: p.uuid,
        nickname: p.nickname,
        isReady: false,
        membershipId: kickReceiptStore.nextMembershipId(),
    }]))

    // 설정이 없으면 시작 때 광대 수 검사에서 막힘, 정원은 방 크기·역할은 그 정원의 추천 구성(방 만들기와 같은 표)·코드로만 들어옴
    const roleCounts = getRecommendedRoleCounts(roomSize)
    const room = {
        id: roomId,
        instanceId: crypto.randomUUID(),
        code: roomCode,
        hostUuid,
        accessType: 'code',
        players: playersMap,
        settings: { maxPlayers: roomSize, jokerCount: roleCounts.JOKER, roleCompositionMode: ROLE_COMPOSITION_MODES.CUSTOM, roleCounts },
        settingsVersion: INIT_SETTINGS_VERSION,
    }
    gameRooms.set(roomId, room)
    players.forEach((p) => {
        playerRoom.set(p.uuid, roomId)
        // 새 방에 앉음 → 앞 방 추방 안내 버림
        forgetKickNotice(p.uuid)
    })

    const payload = buildRoomPayload(room)

    // 줄 설 때 소켓을 채널에 넣고 match_found 알림 (이 서버 소켓이면 지금 방 표시까지)
    // 이 서버에 없으면 그 소켓 id 채널로 (서버 여러 대면 어댑터가 다른 서버 소켓에 넣고 보냄, 한 대면 끊긴 소켓이라 아무 일 없음)
    players.forEach(({ socketId }) => {
        const matchFound = { ...payload, players: payload.players.map((p) => ({ ...p })) }
        const s = io.sockets.sockets.get(socketId)
        if (!s) {
            joinAndNotifyRemoteSocket(io, socketId, roomId, matchFound)
            return
        }
        s.join(roomId)
        s.data.activeRoomId = roomId
        s.emit('match_found', matchFound)
    })
}

// 다른 서버 소켓: 소켓 id 채널로 방 채널 넣기 + 알림 (지금 방 표시는 그 서버 끊김 처리가 못 봄, 빠른 매칭 켤 때 다시 볼 것)
function joinAndNotifyRemoteSocket(io, socketId, roomId, matchFound) {
    const target = io.in?.(socketId)
    if (typeof target?.socketsJoin !== 'function') return
    target.socketsJoin(roomId)
    io.to(socketId).emit('match_found', matchFound)
}

// 자동 매칭 줄에서 빠지기
function handleLeaveMatchmaking(uuid) {
    matchmakingQueue.delete(uuid)
    const pendingJoin = pendingJoins.get(uuid)
    if (pendingJoin) pendingJoin.cancelled = true
}

module.exports = {
    isRandomMatchAllowed,
    handleJoinMatchmaking,
    handleLeaveMatchmaking,
}
