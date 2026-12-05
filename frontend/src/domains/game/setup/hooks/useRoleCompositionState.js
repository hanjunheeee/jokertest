// 직업 구성 상태 (직업별 수, 구성 방식은 늘 직접 지정)
// GameSetupPanel·모바일 설정 폼 훅이 씀
// 자동/직접 지정을 합침 (사용자 결정 2026-12-05): 처음엔 정원의 추천 구성, 방장이 정원을 바꾸면 새 정원의 추천 구성으로 다시 채움
// 대기방 설정 바꾸기로 열면 방에 저장된 수를 보여 줌 (정원을 바꾸기 전까지)
import { useMemo, useState } from "react"
import { CUSTOM_ROLE_KEYS, ROLE_COMPOSITION_MODES } from "../constants/roleComposition.js"
import { STEPPER_ITEMS_BY_ID } from "../constants/roomSettingsForm.js"
import {
  deriveCitizenCount,
  getFixedRoleCount,
  recommendedOrDefaultRoleCounts,
  validateRoleComposition,
} from "../utils/roleComposition.js"

// 첫 값에 정원이 없을 때(새 방) 쓰는 정원 = 정원 칸 처음 값
const DEFAULT_MAX_PLAYERS = STEPPER_ITEMS_BY_ID["max-players"]?.defaultValue

function pickCustomRoleCounts(source) {
  const picked = {}
  for (const key of CUSTOM_ROLE_KEYS) {
    if (Number.isInteger(source?.[key])) picked[key] = source[key]
  }
  return picked
}

// initialMaxPlayers = 폼 첫 값의 정원 (없으면 정원 칸 처음 값), 첫 값을 다시 채우는 렌더에선 maxPlayers가 아직 옛 값일 수 있어 따로 받음
// 첫 직업 수: 저장된 직접 지정 수가 있으면 그 값(빈 칸은 추천 구성), 없으면(새 방·옛 자동 값) 정원의 추천 구성
export function initialRoleCounts(initialComposition, maxPlayers) {
  const recommended = recommendedOrDefaultRoleCounts(maxPlayers)
  if (initialComposition?.mode === ROLE_COMPOSITION_MODES.CUSTOM && initialComposition?.roleCounts) {
    return { ...recommended, ...pickCustomRoleCounts(initialComposition.roleCounts) }
  }
  return recommended
}

export function useRoleCompositionState({ maxPlayers, initialComposition, initialMaxPlayers, resetKey }) {
  const initial = useMemo(
    () => ({
      roleCounts: initialRoleCounts(initialComposition, initialMaxPlayers ?? DEFAULT_MAX_PLAYERS),
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [initialComposition, initialMaxPlayers, resetKey],
  )

  const [roleCounts, setRoleCounts] = useState(initial.roleCounts)

  const [appliedInitial, setAppliedInitial] = useState(initial)
  if (appliedInitial !== initial) {
    setAppliedInitial(initial)
    setRoleCounts(initial.roleCounts)
  }

  const setRoleCount = (roleKey, next) =>
    setRoleCounts((prev) => ({ ...prev, [roleKey]: next }))

  // 방장이 정원을 바꾸면 그 정원의 추천 구성으로 다시 채움 (useNightTimeEdits의 정원 바꿈 알림으로 부름)
  const resetToRecommended = (nextMaxPlayers) =>
    setRoleCounts(recommendedOrDefaultRoleCounts(nextMaxPlayers))

  const validation = useMemo(
    () => validateRoleComposition({ roleCounts, maxPlayers }),
    [roleCounts, maxPlayers],
  )
  const citizenCount = useMemo(
    () => deriveCitizenCount(maxPlayers, roleCounts),
    [maxPlayers, roleCounts],
  )
  const fixedRoleCount = useMemo(() => getFixedRoleCount(roleCounts), [roleCounts])

  return {
    mode: ROLE_COMPOSITION_MODES.CUSTOM,
    roleCounts,
    setRoleCount,
    resetToRecommended,
    validation,
    citizenCount,
    fixedRoleCount,
  }
}
