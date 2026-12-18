// 채팅 기록 글자 파일, 채널 코드 → 화면 글자 (모르는 코드는 그대로) + 채널 고르기 목록 + 찾기 칸 규칙
// ChatLogsPage가 씀 (관리자는 플레이어 화면 글자를 못 불러서 따로 둠)
const CHANNEL = {
  ROOM: '대기방',
  DAY: '낮 대화',
  DEAD: '죽은 사람',
  JOKER: '광대 채널',
  DOCTOR: '의사 채널',
  GUARD: '경비원 채널',
  WITCH_HUNTER: '마녀사냥꾼 채널',
  CITIZEN: '귀족 채널',
  EMOJI: '이모티콘',
}

export const channelText = (code) => (code ? CHANNEL[code] ?? code : '—')

// 채널 고르기 칸 (값 '' = 전부)
export const CHANNEL_OPTIONS = Object.freeze([
  ['', '전부'],
  ...['ROOM', 'DAY', 'DEAD', 'JOKER', 'DOCTOR', 'GUARD', 'WITCH_HUNTER', 'EMOJI'].map((code) => [code, CHANNEL[code]]),
])

// 낱말만으로는 못 찾음 → 범위 칸 하나는 있어야 함 (서버 규칙과 같음)
const SCOPE_KEYS = ['roomId', 'roomCode', 'gameId', 'userUuid', 'from', 'to']

// 찾기 값 → 낱말 칸 오류 글 (괜찮으면 null)
// 예) { q:'욕' } → '낱말은 …' / { q:'욕', gameId:'g1' } → null
export const queryError = (filters) => {
  if (!filters.q) return null
  if (SCOPE_KEYS.some((key) => filters[key])) return null
  return '낱말은 방 코드·판 번호·회원 UUID·날짜 중 하나와 같이 찾아요.'
}
