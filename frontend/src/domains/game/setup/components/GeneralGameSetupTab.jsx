// 게임 준비 일반 탭 (직업 구성 칸)
// GameSetupPanel이 씀
import { useMemo } from "react"
import { GENERAL_GAME_SETUP } from "../constants/gameSetupOptions.js"
import RoleCompositionSection from "./RoleCompositionSection.jsx"
import SetupTabContent from "./SetupTabContent.jsx"

export default function GeneralGameSetupTab({ checks, ranges, setCheck, setRange, roleComposition, hiddenItemIds }) {
  const items = useMemo(() => {
    const hidden = new Set(hiddenItemIds ?? [])
    return hidden.size === 0
      ? GENERAL_GAME_SETUP
      : GENERAL_GAME_SETUP.filter((item) => !hidden.has(item.id))
  }, [hiddenItemIds])

  return (
    <SetupTabContent
      items={items}
      checks={checks}
      ranges={ranges}
      setCheck={setCheck}
      setRange={setRange}
    >
      <RoleCompositionSection
        roleCounts={roleComposition.roleCounts}
        onChangeRoleCount={roleComposition.setRoleCount}
        maxPlayers={ranges["max-players"]}
        citizenCount={roleComposition.citizenCount}
        fixedRoleCount={roleComposition.fixedRoleCount}
        validation={roleComposition.validation}
      />
    </SetupTabContent>
  )
}
