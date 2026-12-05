// 매칭 설정 파일
// 인원 규칙·자동 매칭 스위치, 입장·초대·줄·시작·방 정보가 사용

// 최소 인원 5명 (개발·시험도 같은 규칙)
const OFFICIAL_MIN_PLAYERS = 5

// 방 크기, 큰 것부터 둠 (줄 채우기·기본 정원이 이 순서에 기댐)
const OFFICIAL_ROOM_SIZES = [10, 8, 6, 5]

// 자동 매칭 기본 꺼짐 (화면이 아직 매칭 결과를 안 받음)
const RANDOM_MATCH_ENABLED = false

// 시험이 자동 매칭 켜고 끄는 덮어쓰기 (운영은 null)
let randomMatchOverride = null

// 자동 매칭 켜졌는지
function isRandomMatchEnabled() {
    return randomMatchOverride ?? RANDOM_MATCH_ENABLED
}

// 시험용: 자동 매칭 덮어쓰기 (null이면 기본값)
function __setRandomMatchmakingEnabledForTests(value) {
    randomMatchOverride = value ?? null
}

// 최소 인원 (NODE_ENV와 상관없이 늘 5명)
function getMinPlayers() {
    return OFFICIAL_MIN_PLAYERS
}

// 시작에 필요한 인원: 방 정원이 다 차야 함 (2026-12-05 사용자 결정, 7명 방은 7명이어야 시작)
// 모자라면 방장이 방 설정에서 정원을 줄여야 함, 정원을 모르면 최소 5명
function getRequiredPlayers(maxPlayers) {
    if (Number.isInteger(maxPlayers) && maxPlayers > OFFICIAL_MIN_PLAYERS) return maxPlayers
    return OFFICIAL_MIN_PLAYERS
}

// 고를 수 있는 방 크기 (늘 10·8·6·5)
function getSupportedRoomSizes() {
    return OFFICIAL_ROOM_SIZES
}

module.exports = {
    OFFICIAL_MIN_PLAYERS,
    OFFICIAL_ROOM_SIZES,
    RANDOM_MATCH_ENABLED,
    isRandomMatchEnabled,
    __setRandomMatchmakingEnabledForTests,
    getMinPlayers,
    getRequiredPlayers,
    getSupportedRoomSizes,
}
