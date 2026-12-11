// 카드 아래 이름표 (테마 색 + 그림자만, 알약 플레이트 없음 — 모바일 목록·피고 카드와 같음)
// InGamePlayerCard가 씀
import { INGAME_PLAYER_NAMEPLATE_CLASS } from "../../constants/board/ingamePlayerAssets.js"
import {
  buildInGamePlayerNameplateStyle,
  resolveInGamePlayerCardThemeStyles,
} from "../../utils/playerCardStyles.js"
import { PLAYER_LIST_NICKNAME_CLASS, resolvePlayerListNicknameStyle } from "../../utils/chatNameBand.js"

export default function InGamePlayerNameplate({
  nickname = "",
  theme = null,
  voteHighlight = false,
}) {
  const themeStyles = resolveInGamePlayerCardThemeStyles(theme, voteHighlight)
  if (!nickname) return null

  const listStyle = resolvePlayerListNicknameStyle(themeStyles)

  return (
    <p
      className={`${INGAME_PLAYER_NAMEPLATE_CLASS} ${PLAYER_LIST_NICKNAME_CLASS}`}
      style={{ ...buildInGamePlayerNameplateStyle(themeStyles), ...listStyle }}
      data-ingame-nameplate-plain=""
    >
      {nickname}
    </p>
  )
}