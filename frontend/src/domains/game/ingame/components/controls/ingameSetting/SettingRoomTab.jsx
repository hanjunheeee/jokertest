// 설정 창 방관리 탭(방장만): 다음 판 방 안내 한 줄
// 설정 창 내용(SettingPanelContent)이 사용
import { INGAME_SETTING_ROOM_NOTICE } from "../../../constants/controls/ingameSetting/ingameSettingData.js"
import { TAB_BODY_CLASS } from "../../../constants/controls/ingameSetting/ingameSettingLayout.js"

const NOTICE_CLASS =
  "mt-[0.45rem] px-[0.6rem] text-left font-subheading app-text-scaled [--app-text-size:clamp(0.78rem,1vw,0.92rem)] leading-snug text-[#f0e0c8]/85"

export default function SettingRoomTab() {
  return (
    <div className={TAB_BODY_CLASS}>
      <p className={NOTICE_CLASS} data-testid="ingame-room-tab-notice">
        {INGAME_SETTING_ROOM_NOTICE}
      </p>
    </div>
  )
}