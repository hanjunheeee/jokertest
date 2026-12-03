// 플레이어 카드 한 장 (틀·사진·이름표·상태 표시·본인 표시·같은 직업 동료 표시)
// 카드 판·재판 연출·상점 스킨 미리보기가 같이 씀
import {
  INGAME_PLAYER_ASSETS,
  FRAME_IMG_CLASS,
  FRAME_SHADOW_LAYER_CLASS,
} from "../../constants/board/ingamePlayerAssets.js"
import { INGAME_PLAYER_STATUS } from "../../../shared/constants/ingamePlayerStatus.js"
import { buildPlayerCardE2eAttrs } from "../../constants/ingameE2eHooks.js"
import InGamePlayerFrameStroke from "./InGamePlayerFrameStroke.jsx"
import InGamePlayerNameplate from "./InGamePlayerNameplate.jsx"
import InGamePlayerStatusOverlay from "./InGamePlayerStatusOverlay.jsx"
import { resolveInGamePlayerFrameSrc } from "../../utils/pickInGamePlayerFrame.js"
import { resolveInGamePlayerCardThemeStyles } from "../../utils/playerCardStyles.js"
import PlayerPortraitFrame from "@/shared/ui/PlayerPortraitFrame.jsx"
import PublicAsset from "@/shared/ui/PublicAsset"

// 동료 표시 모양: "나" 표시와 같은 자리(동료는 내가 아니라 안 겹침), 금색 "나"와 헷갈리지 않게 풀빛
const ALLY_BADGE_CLASS =
  "absolute left-1/2 top-0 z-20 -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-full border border-[#9fe0c4] bg-[#0f3327] px-1.5 py-0.5 text-[0.6rem] font-semibold tracking-wide text-[#d9fff0] shadow-[0_2px_6px_rgba(0,0,0,0.5)]"

// allyLabel: 같은 직업 동료면 "동료 의사" 같은 글 (내 화면에만 옴, 없으면 표시 안 그림)
export default function InGamePlayerCard({
  portraitSrc,
  frameSrc = INGAME_PLAYER_ASSETS.cardFrame,
  nickname = "",
  status = INGAME_PLAYER_STATUS.ALIVE,
  theme = null,
  voteHighlight = false,
  isSelf = false,
  allyLabel = null,
  plainNickname = false,
  className = "",
}) {
  const styles = resolveInGamePlayerCardThemeStyles(theme, voteHighlight)
  const displayFrameSrc = resolveInGamePlayerFrameSrc(frameSrc, status)

  return (
    <div
      className={`relative shrink-0 [container-type:inline-size] ${className}`}
      {...buildPlayerCardE2eAttrs({ nickname, status, isSelf })}
    >
      <div
        className={`relative w-full overflow-visible ${isSelf ? "ring-2 ring-[#f3d28d]/80 ring-offset-2 ring-offset-black/40 rounded-full" : ""}`}
      >
        <PlayerPortraitFrame variant="ingameCard" src={portraitSrc} />
        <InGamePlayerStatusOverlay status={status} />
        {isSelf ? (
          <span
            className="absolute left-1/2 top-0 z-20 -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#f3d28d] bg-[#3a1a0c] px-1.5 py-0.5 text-[0.6rem] font-semibold tracking-wide text-[#ffe2ad] shadow-[0_2px_6px_rgba(0,0,0,0.5)]"
            aria-label="본인"
          >
            나
          </span>
        ) : null}
        {allyLabel && !isSelf ? (
          <span className={ALLY_BADGE_CLASS} title={allyLabel} data-ingame-ally-badge={allyLabel}>
            동료
          </span>
        ) : null}

        <div className="relative z-10 w-full overflow-visible">
          {styles ? (
            <InGamePlayerFrameStroke
              frameSrc={displayFrameSrc}
              color={styles.color}
              scale={styles.frameStrokeScale}
            />
          ) : null}
          <PublicAsset
            src={displayFrameSrc}
            alt=""
            className={FRAME_SHADOW_LAYER_CLASS}
            aria-hidden="true"
          />
          <PublicAsset
            src={displayFrameSrc}
            alt=""
            className={FRAME_IMG_CLASS}
          />
        </div>

        {nickname ? (
          <InGamePlayerNameplate
            nickname={nickname}
            theme={theme}
            voteHighlight={voteHighlight}
            plainNickname={plainNickname}
          />
        ) : null}
      </div>
    </div>
  )
}
