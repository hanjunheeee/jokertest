// 직업 구성 상수: 구성 방식 이름, 지정할 직업·이름, 인원 상한, 정원별 추천 구성
// 직업 구성 화면·폼 계산·요청 만들기·저장값 정리가 씀, 시험도 씀
// 자동/직접 지정은 하나로 합침 (사용자 결정 2026-12-05): 정원별 추천 구성이 미리 들어가고 방장이 조정, 요청은 늘 custom

// 구성 방식 (auto는 옛 저장값·옛 방을 읽을 때만 씀)
export const ROLE_COMPOSITION_MODES = Object.freeze({ AUTO: "auto", CUSTOM: "custom" })

// 직접 지정할 수 있는 직업 (시민은 남은 자리로 계산)
export const CUSTOM_ROLE_KEYS = Object.freeze(["JOKER", "DOCTOR", "GUARD", "WITCH_HUNTER"])

// 직업 이름
export const CUSTOM_ROLE_LABELS = Object.freeze({
  JOKER: "광대",
  DOCTOR: "의사",
  GUARD: "경비원",
  WITCH_HUNTER: "마녀사냥꾼",
})

// 시민 직업의 화면 이름 ("귀족"으로 통일, 사용자 결정 2026-11-16)
export const CITIZEN_ROLE_LABEL = "귀족"

// 특수 직업 하나당 최대 인원
export const MAX_SPECIAL_ROLE_COUNT = 2

// 직접 지정할 때 광대 최소·최대
export const MIN_CUSTOM_JOKER_COUNT = 1
export const MAX_CUSTOM_JOKER_COUNT = MAX_SPECIAL_ROLE_COUNT

// 직접 지정 처음 값
export const DEFAULT_CUSTOM_ROLE_COUNTS = Object.freeze({
  JOKER: 1,
  DOCTOR: 0,
  GUARD: 0,
  WITCH_HUNTER: 0,
})

// 정원별 추천 구성 (사용자 결정 2026-12-05, 서버 표와 같음), 귀족은 남는 자리
// 5명: 광대1 의사1 / 6명: +경비원1 / 7명: +마녀사냥꾼1 / 8명: 광대2 의사2 경비원1 마녀사냥꾼1 / 9명: 경비원2 / 10명: 마녀사냥꾼2
export const RECOMMENDED_ROLE_COUNTS = Object.freeze({
  5: Object.freeze({ JOKER: 1, DOCTOR: 1, GUARD: 0, WITCH_HUNTER: 0 }),
  6: Object.freeze({ JOKER: 1, DOCTOR: 1, GUARD: 1, WITCH_HUNTER: 0 }),
  7: Object.freeze({ JOKER: 1, DOCTOR: 1, GUARD: 1, WITCH_HUNTER: 1 }),
  8: Object.freeze({ JOKER: 2, DOCTOR: 2, GUARD: 1, WITCH_HUNTER: 1 }),
  9: Object.freeze({ JOKER: 2, DOCTOR: 2, GUARD: 2, WITCH_HUNTER: 1 }),
  10: Object.freeze({ JOKER: 2, DOCTOR: 2, GUARD: 2, WITCH_HUNTER: 2 }),
})
