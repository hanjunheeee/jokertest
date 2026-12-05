// 방 설정 폼 값·제출 (데스크톱 GameSetupPanel 안에 있던 계산을 그대로 옮김)
// 방 설정 SetupPanel(만들기)·대기방 설정 변경 시트(편집)가 씀
import { useMemo } from "react"
import { ALL_SETUP_ITEMS } from "@/domains/game/setup/constants/roomSettingsForm.js"
import { useSetupTabState } from "@/domains/game/setup/hooks/useSetupTabState.js"
import { useRoleCompositionState } from "@/domains/game/setup/hooks/useRoleCompositionState.js"
import { useNightTimeEdits } from "@/domains/game/setup/hooks/useNightTimeEdits.js"
import { buildCreateRoomPayload } from "@/domains/game/setup/utils/buildCreateRoomPayload.js"
import {
  NON_EDITABLE_SETUP_ITEM_IDS,
  mergeSpecifiedRoleTimes,
} from "@/domains/game/setup/utils/roomSettingsForm.js"

// 폼 상태·숨길 항목·제출 동작
export function useSetupForm({ mode, initialFormState, formResetKey, isCreating, submitDisabled, onSubmit }) {
  const isEditMode = mode === "edit"
  const { checks, ranges, setCheck, setRange } = useSetupTabState(ALL_SETUP_ITEMS, {
    initialState: initialFormState,
    resetKey: formResetKey,
  })
  const roleComposition = useRoleCompositionState({
    maxPlayers: ranges["max-players"],
    initialComposition: initialFormState?.roleComposition ?? null,
    initialMaxPlayers: initialFormState?.ranges?.["max-players"],
    resetKey: formResetKey,
  })
  // 정원을 바꾸면 직업 구성을 그 정원의 추천 구성으로 다시 채움 (데스크톱과 같음)
  const { editedRoleTimeIds, handleSetRange } = useNightTimeEdits({
    ranges, setRange, initialFormState, formResetKey,
    onMaxPlayersChange: roleComposition.resetToRecommended,
  })

  // 편집 모드면 방 만든 뒤 못 바꾸는 항목 숨김 (데스크톱과 같음)
  const hiddenIds = useMemo(
    () => new Set(isEditMode ? NON_EDITABLE_SETUP_ITEM_IDS : []),
    [isEditMode],
  )

  const canSubmit = roleComposition.validation.ok && !isCreating && !submitDisabled

  // 제출: 편집은 폼 값 그대로, 만들기는 방 만들기 payload로 바꿔서 넘김
  const submit = () => {
    if (!canSubmit) return
    const composition = { mode: roleComposition.mode, roleCounts: roleComposition.roleCounts }
    if (isEditMode) {
      onSubmit({
        checks,
        ranges,
        roleComposition: composition,
        specifiedRoleNightActionTimes: mergeSpecifiedRoleTimes(
          initialFormState?.specifiedRoleNightActionTimes ?? [], editedRoleTimeIds,
        ),
      })
      return
    }
    // 새로 만들 때도 손댄 직업만 따로 실음 (데스크톱 GameSetupPanel과 같음, known 1-14)
    onSubmit(
      buildCreateRoomPayload({
        checks,
        ranges,
        roleComposition: composition,
        specifiedRoleNightActionTimes: mergeSpecifiedRoleTimes(
          initialFormState?.specifiedRoleNightActionTimes ?? [], editedRoleTimeIds,
        ),
      }),
    )
  }

  return {
    isEditMode,
    checks,
    ranges,
    setCheck,
    setRange: handleSetRange,
    roleComposition,
    hiddenIds,
    canSubmit,
    submit,
  }
}
