// 대기방 상태 저장소: 지금 방·사람·방장·설정, 빠른 매칭 찾는 중 표시
// 대기방·mode·setup·result 훅, 인게임·로비 초대 수락·효과음 런타임이 씀
import { create } from 'zustand'
import { normalizeRoomPayload } from '../utils/normalizeRoomPayload.js'
import { LOCAL_ROOM_TRUST_MS, ROOM_RECOVER_SUPPRESS_MS } from '../constants/roomTiming.js'

// 이 계정이 지금 방에 앉은 소속 id (없으면 null)
export function selectRoomMembershipId(state, uuid) {
    if (typeof uuid !== 'string' || uuid.length === 0) return null
    const seated = (state?.players ?? []).find((player) => player?.uuid === uuid)
    const membershipId = seated?.membershipId
    return typeof membershipId === 'string' && membershipId.length > 0 ? membershipId : null
}

// 받은 강퇴 이벤트가 지금 방·지금 내 소속을 가리키는지 (옛 방·옛 소속 강퇴는 무시)
export function isCurrentRoomKickEvent(state, payload) {
    if (payload === null || typeof payload !== 'object') return false
    if (!state?.isInRoom) return false
    // 방·방 인스턴스·서버 부팅 셋 다 같아야 지금 방
    if (typeof payload.roomId !== 'string' || payload.roomId !== state.roomId) return false
    if (typeof payload.roomInstanceId !== 'string' || payload.roomInstanceId !== state.roomInstanceId) return false
    if (typeof payload.bootEpoch !== 'string' || payload.bootEpoch !== state.bootEpoch) return false
    // 강퇴 대상 소속 id가 지금 앉은 소속과 같아야 함
    const mine = selectRoomMembershipId(state, payload.targetUuid)
    if (mine === null) return false
    return payload.targetMembershipId === mine
}

// 대기방 저장소 (바뀔 때마다 roomRevision 올림, 강퇴 확인이 그사이 반영 있었는지 봄)
export const useMatchingStore = create((set) => ({
    // 빠른 매칭 찾는 중 (mode/useMatchmakingSearch가 켜고 끔)
    isSearching: false,

    isInRoom: false,

    roomId: null,

    roomCode: null,

    // 방 이름 ("닉네임의 방"), 서버 방 값에 title 칸이 없으면 null
    title: null,

    players: [],

    hostUuid: null,

    // 같은 방 id라도 다시 만든 방·서버 재시작을 가르는 값
    roomInstanceId: null,
    bootEpoch: null,

    canStart: false,

    // 서버가 방 값에 실어 보낸 시작 최소 인원, 칸이 없으면 null (화면은 null·이상한 값이면 5명으로 봄)
    minPlayers: null,

    // 공개/코드 방, 방 설정, 설정 버전 (버전으로 옛 응답 가름)
    accessType: null,
    settings: null,
    settingsVersion: null,

    // 방 반영 횟수
    roomRevision: 0,

    // 방 만든 직후 서버 확인 전까지 목록으로 튕기지 않게 (타임스탬프)
    roomLocalTrustUntil: 0,

    // 나가기·삭제 직후 멀티플레이 복구가 옛 방으로 다시 끌어오지 않게 (타임스탬프)
    roomRecoverSuppressUntil: 0,

    // 방 목록으로 보낸 뒤 띄울 안내 문구 (추방 등), 확인하면 지움
    matchingLobbyNotice: null,

    setMatchingLobbyNotice: (message) =>
        set({
            matchingLobbyNotice: typeof message === "string" && message.trim().length > 0
                ? message.trim()
                : null,
        }),

    dismissMatchingLobbyNotice: () => set({ matchingLobbyNotice: null }),

    // 빠른 매칭 찾기 켜기·끄기
    startSearch: () => set({ isSearching: true}),
    stopSearch: () => set({isSearching: false}),

    // 확인된 방 통째로 넣기 (안 온 값은 기본값)
    // 방 이름은 같은 방이면 안 바뀜 → 이번 값에 title 칸이 없어도 같은 방이면 앞 이름을 둠 (다른 방이면 지움)
    // roomId/id 등 필드 이름 차이는 normalizeRoomPayload가 맞춤, title·minPlayers는 받은 값에서 따로 꺼냄
    setRoom: (raw) => {
        const room = normalizeRoomPayload(raw)
        if (!room) return
        const title = raw.title ?? null
        const minPlayers = raw.minPlayers ?? null
        set((s) => ({
            isSearching: false, isInRoom: true, ...room,
            title: title ?? (s.isInRoom && s.roomId === room.roomId ? s.title : null),
            minPlayers,
            roomRevision: s.roomRevision + 1,
        }))
    },

    // 방 만들기·복구 직후 잠깐 로컬 방 상태를 믿음
    markLocalRoomTrust: () =>
        set({ roomLocalTrustUntil: Date.now() + LOCAL_ROOM_TRUST_MS }),

    clearLocalRoomTrust: () => set({ roomLocalTrustUntil: 0 }),

    suppressRoomRecover: (durationMs = ROOM_RECOVER_SUPPRESS_MS) =>
        set({ roomRecoverSuppressUntil: Date.now() + durationMs }),

    // 설정 바뀜 방송 반영: 온 값만 바꾸고 나머지는 그대로 둠
    applyRoomSettings: ({ settings, settingsVersion, accessType, players, canStart, hostUuid, minPlayers }) =>
        set((s) => ({
            accessType: accessType ?? s.accessType,
            settings: settings ?? s.settings,
            settingsVersion: settingsVersion ?? s.settingsVersion,
            players: Array.isArray(players) ? players : s.players,
            canStart: canStart ?? s.canStart,
            hostUuid: hostUuid ?? s.hostUuid,
            // 정원을 바꾸면 시작에 필요한 인원(= 정원)도 같이 바뀜 (안 받으면 시작 단추가 옛 정원 기준으로 꺼진 채 남음)
            minPlayers: minPlayers ?? s.minPlayers,
            roomRevision: s.roomRevision + 1,
        })),

    // 입장한 사람 넣기 (같은 사람이 이미 있으면 새 값으로 바꿔 두 번 안 들어가게)
    addPlayer: (player, canStart) =>
        set((s) => ({
            players: s.players.some((p) => p.uuid === player?.uuid)
                ? s.players.map((p) => (p.uuid === player.uuid ? player : p))
                : [...s.players, player],
            canStart: canStart ?? s.canStart,
            roomRevision: s.roomRevision + 1,
        })),

    // 나간 사람 빼기
    removePlayer: (uuid, canStart) =>
        set((s) => ({
            players: s.players.filter((p) => p.uuid !== uuid),
            canStart: canStart ?? s.canStart,
            roomRevision: s.roomRevision + 1,
        })),

    // 방장 바꾸기
    updateHost: (hostUuid, canStart) =>
        set((s) => ({ hostUuid, canStart: canStart ?? s.canStart, roomRevision: s.roomRevision + 1 })),

    // 한 사람 준비 바꾸기 (준비 순번 오면 같이 저장)
    setPlayerReady: (uuid, isReady, canStart, readyRevision) =>
        set((s) => ({
            players: s.players.map((p) => (p.uuid === uuid
                ? { ...p, isReady, ...(Number.isInteger(readyRevision) ? { readyRevision } : {}) }
                : p)),
            canStart: canStart ?? s.canStart,
            roomRevision: s.roomRevision + 1,
        })),

    // 방 비우기
    clearRoom: () =>
        set((s) => ({
            isSearching: false, isInRoom: false, roomId: null, roomCode: null, title: null, players: [], hostUuid: null,
            canStart: false, minPlayers: null,
            roomInstanceId: null, bootEpoch: null,
            accessType: null, settings: null, settingsVersion: null,
            roomLocalTrustUntil: 0,
            roomRevision: s.roomRevision + 1,
        })),
}))
