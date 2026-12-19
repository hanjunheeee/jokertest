// 재판·입장 연출 후 시간 흐름 바 아래 「최후의 변론」 (시트는 열 때만, 닫기는 화면 빈 곳 클릭)
import { useInGameTribunalUi } from "../../context/InGameTribunalUiContext.jsx"
import { INGAME_CONTROLS_ASSETS } from "../../constants/controls/ingameControlsAssets.js"
import {
  TIMEBAR_TRIBUNAL_OPEN_BTN_CLASS,
  TIMEBAR_TRIBUNAL_OPEN_BTN_IMG_CLASS,
  TIMEBAR_TRIBUNAL_OPEN_BTN_LABEL_CLASS,
  TIMEBAR_TRIBUNAL_OPEN_ROW_CLASS,
} from "../../constants/timebar/ingameTribunalOpenButtonLayout.js"
import PublicAsset from "@/shared/ui/PublicAsset.jsx"

export default function InGameTribunalOpenButton() {
  const tribunalUi = useInGameTribunalUi()
  if (!tribunalUi?.showTribunalOpenButton || tribunalUi.tribunalSheetOpen) return null

  return (
    <div className={TIMEBAR_TRIBUNAL_OPEN_ROW_CLASS}>
      <button
        type="button"
        aria-label="최후의 변론 열기"
        data-testid="tribunal-presentation-open"
        className={TIMEBAR_TRIBUNAL_OPEN_BTN_CLASS}
        onClick={tribunalUi.openTribunalSheet}
      >
        <PublicAsset
          src={INGAME_CONTROLS_ASSETS.tribunalOpen}
          alt=""
          className={TIMEBAR_TRIBUNAL_OPEN_BTN_IMG_CLASS}
        />
        <span className={TIMEBAR_TRIBUNAL_OPEN_BTN_LABEL_CLASS}>최후의 변론</span>
      </button>
    </div>
  )
}