// 플레이어 목록 한 줄: 초상·닉네임·상태, 행동 가능하면 카드 메뉴와 같은 버튼
// PC 옆 창·모바일 목록 시트가 씀
import { useContext } from "react"
import { InGameActionContext } from "../../context/InGameActionContext.jsx"
import { INGAME_PLAYER_STATUS } from "@/domains/game/shared/constants/ingamePlayerStatus.js"
import { useInGamePlayerSessionContext } from "../InGamePlayerSessionContext.js"
import { resolvePlayerRecordListProfileAssets } from "../../constants/controls/playerRecordList/ingamePlayerRecordListData.js"
import {
  PROFILE_PORTRAIT_PHOTO_WRAP_CLASS,
  PROFILE_PORTRAIT_WRAP_CLASS,
} from "../../constants/controls/playerRecordList/ingamePlayerRecordListLayout.js"
import { PLAYER_LIST_NICKNAME_CLASS, resolvePlayerListNicknameStyle } from "../../utils/chatNameBand.js"
import { isInGameSelfPlayer } from "../../utils/isInGameSelfPlayer.js"
import MenuButton from "../board/MenuButton.jsx"
import { INGAME_CARD_MENU_ITEM_KINDS as KINDS } from "../../constants/board/playerCardMenu.js"
import PlayerProfilePortrait from "@/shared/ui/PlayerProfilePortrait.jsx"
import PublicAsset from "@/shared/ui/PublicAsset.jsx"
import { useInGameStore } from "../../store/ingameStore.js"
import { INGAME_ROSTER_DEATH_BADGE_SRC } from "../../constants/roster/ingameRosterAssets.js"
import { rosterVoteReceiptCount } from "../../utils/rosterVoteReceipts.js"
import RosterVoteReceiptStrip from "./RosterVoteReceiptStrip.jsx"

const ROW_CLASS =
  "list-none border-b border-[#3a2818]/60 py-2.5 last:border-b-0"

const HIGHLIGHT_CLASS = "rounded-sm bg-[#f3dcb0]/15 ring-1 ring-[#b08a4a]/50"

const DEAD_ROW_CLASS = "relative overflow-hidden rounded-sm"

const DEAD_PLATE_CLASS =
  "pointer-events-none absolute inset-0 z-0 rounded-[inherit] bg-black/35"

const CANCEL_TONE_KINDS = new Set([KINDS.DAY_VOTE_CANCEL, KINDS.NIGHT_ACTION_CANCEL, KINDS.TRIBUNAL_GUILTY])

const STATUS_LABEL = {
  [INGAME_PLAYER_STATUS.DEAD]: "사망",
  [INGAME_PLAYER_STATUS.DISCONNECTED]: "연결 끊김",
}

export default function PlayerRosterRow({ player, index, items, localPlayerId, rosterSelect }) {
  const actionCtx = useContext(InGameActionContext)
  const { getThemeStylesByPlayerId } = useInGamePlayerSessionContext()
  const profile = resolvePlayerRecordListProfileAssets(player, index)
  const themeStyles = getThemeStylesByPlayerId(player.id)
  const nicknameStyle = resolvePlayerListNicknameStyle(themeStyles)
  const isSelf = isInGameSelfPlayer(player.id, localPlayerId)
  const visibleItems = items.filter((item) => item.visible !== false)
  const highlight =
    player.id === actionCtx?.selectedDayVoteTargetId
    || player.id === actionCtx?.selectedNightTargetId
  const isDead = player.status === INGAME_PLAYER_STATUS.DEAD
  const statusLabel = !isDead ? (STATUS_LABEL[player.status] ?? null) : null
  const disabledHints = isDead ? [] : [...new Set(
    visibleItems.filter((item) => !item.enabled && item.disabledReason).map((item) => item.disabledReason),
  )]
  // 죽은 줄은 켜진 행동이 있을 때만 단추 (마녀사냥꾼은 죽은 사람만 고름, 폰 세로 화면은 이 목록이 밤 행동의 유일한 길), 없으면 사망 배지
  const showActionButtons = visibleItems.length > 0 && (!isDead || visibleItems.some((item) => item.enabled))
  const voteReceiptCount = useInGameStore((s) => rosterVoteReceiptCount(s.state, player.id))
  const phase = useInGameStore((s) => s.state?.phase ?? null)
  const showDisabledHints = phase !== "TRIBUNAL"

  return (
    <li
      className={`${ROW_CLASS} ${isDead ? DEAD_ROW_CLASS : ""} ${highlight && !isDead ? HIGHLIGHT_CLASS : ""}`.trim()}
      data-roster-player={player.id}
      {...(isDead ? { "data-roster-dead": "" } : {})}
    >
      {isDead ? <div className={DEAD_PLATE_CLASS} aria-hidden data-roster-death-plate="" /> : null}
      <div className="relative z-[1] flex min-w-0 items-center gap-2 overflow-visible">
        <div className="flex shrink-0 flex-col items-start overflow-visible">
          <PlayerProfilePortrait
            photoSrc={profile.profilePhotoSrc}
            frameSrc={profile.profileBorderSrc}
            wrapClassName={`${PROFILE_PORTRAIT_WRAP_CLASS} h-11 w-11`}
            photoWrapClassName={PROFILE_PORTRAIT_PHOTO_WRAP_CLASS}
          />
          <RosterVoteReceiptStrip count={voteReceiptCount} />
        </div>
        <div className="min-w-0 flex-1">
          <p
            className={`truncate font-display text-[1rem] font-semibold leading-tight antialiased ${nicknameStyle ? PLAYER_LIST_NICKNAME_CLASS : "text-[#2c1d11]"}`}
            style={nicknameStyle ?? undefined}
            data-roster-nickname=""
          >
            {player.nickname}
            {isSelf ? " (나)" : ""}
          </p>
          {statusLabel ? (
            <p className="mt-0.5 text-[0.72rem] font-bold text-[#2c1d11]">{statusLabel}</p>
          ) : null}
        </div>
        {isDead && !showActionButtons ? (
          <div
            className="ml-1 flex w-[8.25rem] shrink-0 items-center justify-end"
            data-roster-death-badge=""
            aria-label="사망"
          >
            <PublicAsset
              src={INGAME_ROSTER_DEATH_BADGE_SRC}
              alt=""
              className="block h-8 w-full max-w-full select-none object-contain object-center"
            />
          </div>
        ) : showActionButtons ? (
          <div
            className="ml-1 flex shrink-0 flex-col items-end justify-center gap-1"
            role="group"
            aria-label={`${player.nickname} 행동`}
          >
            {visibleItems.map((item) => (
              <MenuButton
                key={item.kind}
                kind={item.kind}
                size="compact"
                showDisabledReason={false}
                label={item.label}
                tone={CANCEL_TONE_KINDS.has(item.kind) ? "cancel" : "confirm"}
                disabled={!item.enabled}
                disabledReason={item.disabledReason}
                onClick={() => {
                  if (!item.enabled) return
                  rosterSelect?.(player.id, item.kind)
                }}
              />
            ))}
          </div>
        ) : null}
      </div>
      {showDisabledHints && disabledHints.length > 0 ? (
        <p className="relative z-[1] mt-1 text-right text-[0.8rem] font-bold leading-snug text-[#2c1d11]">
          {disabledHints[0]}
        </p>
      ) : null}
    </li>
  )
}