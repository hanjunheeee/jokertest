// 역할 구성 구역: 역할별 인원 줄·귀족 수 요약·오류 표시 (정원별 추천 구성에서 방장이 조정, 자동/직접 고르기는 없앰)
// 방 설정 화면·대기방 설정 변경 시트가 사용, 글·범위 계산은 데스크톱 RoleCompositionSection과 같음
import {
  CITIZEN_ROLE_LABEL,
  CUSTOM_ROLE_KEYS,
  CUSTOM_ROLE_LABELS,
} from "@/domains/game/setup/constants/roleComposition.js"
import { getRoleCountRange } from "@/domains/game/setup/utils/roleComposition.js"
import { SETTING_LOOKS } from "./settingLooks.js"
import StepperRow from "./StepperRow.jsx"

// roleComposition = 데스크톱 useRoleCompositionState 결과 그대로
export default function RoleComposition({ look: lookName, roleComposition, maxPlayers }) {
  const { roleCounts, setRoleCount, citizenCount, fixedRoleCount, validation } = roleComposition
  const role = SETTING_LOOKS[lookName].role

  return (
    <div className={role.wrap} data-setup-role-composition>
      {CUSTOM_ROLE_KEYS.map((roleKey) => {
        const range = getRoleCountRange(roleKey, maxPlayers)
        return (
          <StepperRow
            key={roleKey}
            look={lookName}
            label={`${CUSTOM_ROLE_LABELS[roleKey]} 인원`}
            value={roleCounts[roleKey]}
            min={range.min}
            max={range.max}
            unit="명"
            onChange={(next) => setRoleCount(roleKey, next)}
          />
        )
      })}

      <div className={role.summary} data-setup-role-composition-summary>
        <p className={`${role.line} ${role.note}`}>
          {CITIZEN_ROLE_LABEL}: {citizenCount === null ? "-" : `${citizenCount}명`} (자동 계산)
        </p>
        <p className={`${role.line} ${role.note}`}>
          지정한 인원 합계: {Number.isInteger(fixedRoleCount) ? fixedRoleCount : "-"} / {maxPlayers}명
        </p>
        <p className={`${role.line} ${role.note}`}>
          귀족 수는 정원에서 지정한 역할을 뺀 나머지로 정해집니다.
        </p>
        {validation.ok ? null : (
          <p role="alert" className={`${role.line} ${role.error}`}>
            {validation.message}
          </p>
        )}
      </div>
    </div>
  )
}
