// 설정 창 탭·소리 훅: 고른 탭 기억, 방장 아니면 방장 탭 숨기기, 소리 설정 값
// 설정 창 내용(SettingPanelContent)·모바일 설정 시트가 사용, 고른 탭은 settings 스토어에 둠
import { useMemo } from "react"
import {
  INGAME_SETTING_DEFAULT_TAB,
  INGAME_SETTING_TABS,
} from "../constants/controls/ingameSetting/ingameSettingData.js"
import { useSoundSettings } from "../../../../shared/hooks/useSoundSettings.js"
import { useSettingsStore } from "../../../settings/store/settingsStore.js"

export function useInGameSettingPanel({ isHost = false } = {}) {
  const storedTab = useSettingsStore((s) => s.inGameSettingTab)
  const setActiveTab = useSettingsStore((s) => s.setInGameSettingTab)
  const { volumes, setVolume, sfxMuted, setSfxMuted } = useSoundSettings()

  const visibleTabs = useMemo(
    () => INGAME_SETTING_TABS.filter((tab) => !tab.hostOnly || isHost),
    [isHost],
  )

  const preferredTab = storedTab ?? INGAME_SETTING_DEFAULT_TAB
  const activeTab = visibleTabs.some((tab) => tab.id === preferredTab)
    ? preferredTab
    : INGAME_SETTING_DEFAULT_TAB

  return { activeTab, setActiveTab, visibleTabs, volumes, setVolume, sfxMuted, setSfxMuted }
}