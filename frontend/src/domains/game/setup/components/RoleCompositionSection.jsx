// 직업 구성 칸 (역할별 인원 줄 + 요약, 정원별 추천 구성에서 방장이 조정)
// GeneralGameSetupTab이 씀
import {
  CITIZEN_ROLE_LABEL,
  CUSTOM_ROLE_KEYS,
  CUSTOM_ROLE_LABELS,
} from "../constants/roleComposition.js"
import { getRoleCountRange } from "../utils/roleComposition.js"
import SetupStepperRow from "./rows/SetupStepperRow.jsx"
import { SETUP_ERROR_BAND_CLASS } from "../constants/setupRowStyles.js"

const SUMMARY_CLASS =
  "flex shrink-0 flex-col items-center gap-[clamp(0.1rem,0.25vh,0.2rem)] border-b border-[#8b7355]/35 py-[clamp(0.15rem,0.32vh,0.26rem)] text-center last:border-b-0"

// 요약 글은 검정, 오류 글은 짙은 빨강 + 밝은 띠 (종이가 어두운 편이라 갈색·밝은 빨강은 흐림)
const SUMMARY_LINE_CLASS =
  "font-subheading app-text-scaled [--app-text-size:clamp(1.02rem,1.38vw,1.16rem)] font-bold leading-snug text-black"

const SUMMARY_ERROR_CLASS =
  `font-subheading app-text-scaled [--app-text-size:clamp(1.02rem,1.38vw,1.16rem)] font-bold leading-snug text-[#300600] ${SETUP_ERROR_BAND_CLASS}`

export default function RoleCompositionSection({
  roleCounts,
  onChangeRoleCount,
  maxPlayers,
  citizenCount,
  fixedRoleCount,
  validation,
}) {
  return (
    <div
      data-setup-role-composition
      className="flex flex-col gap-[clamp(2rem,2.1vh,2.5rem)]"
    >
      {CUSTOM_ROLE_KEYS.map((roleKey) => {
        const range = getRoleCountRange(roleKey, maxPlayers)
        return (
          <SetupStepperRow
            key={roleKey}
            label={`${CUSTOM_ROLE_LABELS[roleKey]} 인원`}
            value={roleCounts[roleKey]}
            min={range.min}
            max={range.max}
            unit="명"
            onChange={(next) => onChangeRoleCount(roleKey, next)}
          />
        )
      })}

      <div className={SUMMARY_CLASS} data-setup-role-composition-summary>
        <p className={SUMMARY_LINE_CLASS}>
          {CITIZEN_ROLE_LABEL}: {citizenCount === null ? "-" : `${citizenCount}명`} (자동 계산)
        </p>
        <p className={SUMMARY_LINE_CLASS}>
          지정한 인원 합계: {Number.isInteger(fixedRoleCount) ? fixedRoleCount : "-"} / {maxPlayers}명
        </p>
        <p className={SUMMARY_LINE_CLASS}>
          귀족 수는 정원에서 지정한 역할을 뺀 나머지로 정해집니다.
        </p>
        {validation.ok ? null : <p className={SUMMARY_ERROR_CLASS}>{validation.message}</p>}
      </div>
    </div>
  )
}
