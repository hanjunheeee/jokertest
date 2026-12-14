// 방 설정 패널: 탭(일반·회의&투표)·양피지 본문(한 열 스크롤)·아래 버튼 줄, 데스크톱 GameSetupPanel과 같은 구성
// GameSetupPage(만들기)가 씀, 대기방 설정 변경 시트는 모양이 달라 줄 부품(game/shared/settings)만 같이 씀
import { useState } from "react"
import { motion } from "framer-motion"
import { UI_REVEAL_TRANSITION } from "@/shared/constants/pageTransitions.js"
import { GENERAL_GAME_SETUP, MEETING_GAME_SETUP } from "@/domains/game/setup/constants/gameSetupOptions.js"
import { useSetupForm } from "@m/domains/game/shared/hooks/useSetupForm.js"
import RoleComposition from "@m/domains/game/shared/settings/RoleComposition.jsx"
import SettingList from "@m/domains/game/shared/settings/SettingList.jsx"
import SetupSettingsScrollArea from "@m/domains/game/shared/settings/SetupSettingsScrollArea.jsx"
import { PARCHMENT_STYLE } from "../constants/setupLayout.js"
import SetupTabs from "./SetupTabs.jsx"
import SetupActions from "./actions/SetupActions.jsx"
import RoomSetupTipClickGuide from "./tip/RoomSetupTipClickGuide.jsx"

const MAX_PLAYERS_SETUP_TIP = <RoomSetupTipClickGuide placement="inline" />

// 설정 패널 (처음 탭은 일반, 역할 구성은 데스크톱처럼 일반 탭 끝에)
export default function SetupPanel({
  visible = true,
  isCreating,
  onCreateGame,
  mode = "create",
  initialFormState = null,
  formResetKey = null,
  submitLabel,
  submitBusyLabel,
  submitDisabled = false,
  onCancel = null,
}) {
  const [activeTab, setActiveTab] = useState("general")
  const form = useSetupForm({
    mode, initialFormState, formResetKey, isCreating, submitDisabled, onSubmit: onCreateGame,
  })

  return (
    <motion.div
      className="flex min-h-0 flex-1 flex-col gap-2"
      initial={{ opacity: 0, y: 12 }}
      animate={visible ? { opacity: 1, y: 0 } : { opacity: 0, y: 12 }}
      transition={UI_REVEAL_TRANSITION}
      style={{ pointerEvents: visible ? "auto" : "none" }}
    >
      <div className="flex min-h-0 flex-1 flex-col gap-2 land:flex-row land:gap-3">
        <div className="shrink-0 land:w-44">
          <SetupTabs activeTab={activeTab} onSelect={setActiveTab} />
        </div>

        <div className="flex min-h-0 flex-1 flex-col">
          <SetupSettingsScrollArea scrollKey={activeTab} parchmentStyle={PARCHMENT_STYLE}>
            {activeTab === "general" ? (
              <SettingList
                look="setup"
                items={GENERAL_GAME_SETUP}
                form={form}
                stepperLabelAccessoryById={{ "max-players": MAX_PLAYERS_SETUP_TIP }}
                after={
                  <RoleComposition look="setup" roleComposition={form.roleComposition} maxPlayers={form.ranges["max-players"]} />
                }
              />
            ) : (
              <SettingList look="setup" items={MEETING_GAME_SETUP} form={form} />
            )}
          </SetupSettingsScrollArea>
        </div>
      </div>

      <SetupActions
        isEditMode={form.isEditMode}
        isCreating={isCreating}
        canSubmit={form.canSubmit}
        submitLabel={submitLabel}
        submitBusyLabel={submitBusyLabel}
        onSubmit={form.submit}
        onCancel={onCancel}
      />
    </motion.div>
  )
}
