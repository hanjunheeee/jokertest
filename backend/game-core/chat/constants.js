// 채팅 상수 파일
// 글자 수·간격·채널 목록, chat·판 열기 검사·socket 채팅이 사용
const { GAME_ROLES } = require('../core/rules/roles')

// 채팅 한 줄 최대 150자
const CHAT_MAX_LENGTH = 150

// 채팅 사이 최소 0.5초
const CHAT_MIN_INTERVAL_MS = 500

// 이모티콘 사이 최소 1초
const EMOJI_MIN_INTERVAL_MS = 1000

// prepare 뒤 5초 넘으면 commit 거절
const CHAT_COMMIT_MAX_AGE_MS = 5000

// 안 보이는 제어 문자·글 방향 바꾸는 문자·폭 없는 글자 막기 (제어 문자를 일부러 잡는 거라 그 검사 규칙은 이 줄만 끔)
// 폭 없는 글자(U+00AD·180E·200B·200C·2060~2064·FEFF)는 금지어 피하기에나 쓰여 막음, 이모지에 쓰는 ZWJ(200D)·변형 선택자(FE0F)는 받음
const BAD_CHARS =
    // eslint-disable-next-line no-control-regex -- 제어 문자 막기가 목적
    /[\u0000-\u0009\u000b\u000c\u000e-\u001f\u007f-\u009f\u00ad\u061c\u180e\u200b\u200c\u200e\u200f\u202a-\u202e\u2060-\u2064\u2066-\u2069\ufeff]/

// 채널 목록: 낮 · 죽은 사람 · 역할별
const CHAT_CHANNELS = Object.freeze({
    DAY: 'DAY',
    DEAD: 'DEAD',
    ...Object.fromEntries(Object.values(GAME_ROLES).map((role) => [role, role])),
})

// 채널별 속도 제한 기록 칸, 역할 채널은 전부 한 칸 같이 사용
const RATE_FIELD = Object.freeze({
    DAY: 'dayChatRateLimit',
    DEAD: 'deadChatRateLimit',
    ...Object.fromEntries(Object.values(GAME_ROLES).map((role) => [role, 'jokerChatRateLimit'])),
})

module.exports = {
    CHAT_MAX_LENGTH,
    CHAT_MIN_INTERVAL_MS,
    EMOJI_MIN_INTERVAL_MS,
    CHAT_COMMIT_MAX_AGE_MS,
    BAD_CHARS,
    CHAT_CHANNELS,
    RATE_FIELD,
}