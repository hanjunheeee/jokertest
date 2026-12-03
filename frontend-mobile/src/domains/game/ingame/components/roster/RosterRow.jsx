// 플레이어 목록 한 줄: 초상·닉네임·상태, 행동 가능하면 카드 메뉴와 같은 버튼
// PlayerRosterSheet(양피지 시트)가 씀, 닉네임은 테마 색+그림자만 (직업 글은 노출 안 함)
import { useContext } from "react"
import { InGameActionContext } from "@/domains/game/ingame/context/InGameActionContext.jsx"
import { INGAME_PLAYER_STATUS } from "@/domains/game/shared/constants/ingamePlayerStatus.js"
import { useInGamePlayerSessionContext } from "@/domains/game/ingame/components/InGamePlayerSessionContext.js"
import { resolvePlayerRecordListProfileAssets } from "@/domains/game/ingame/constants/controls/playerRecordList/ingamePlayerRecordListData.js"
import { PLAYER_LIST_NICKNAME_CLASS, resolvePlayerListNicknameStyle } from "@/domains/game/ingame/utils/chatNameBand.js"
import { isInGameSelfPlayer } from "@/domains/game/ingame/utils/isInGameSelfPlayer.js"
import MenuButton from "@m/domains/game/ingame/components/board/MenuButton.jsx"
import { INGAME_CARD_MENU_ITEM_KINDS as KINDS } from "@/domains/game/ingame/constants/board/playerCardMenu.js"
import Portrait from "@m/domains/game/ingame/components/sheets/parts/Portrait.jsx"
import PublicAsset from "@/shared/ui/PublicAsset.jsx"
import { useInGameStore } from "@/domains/game/ingame/store/ingameStore.js"
import { MOBILE_ROSTER_DEATH_BADGE_SRC } from "@m/domains/game/ingame/constants/roster/mobileRosterAssets.js"
import { rosterVoteReceiptCount } from "@m/domains/game/ingame/utils/rosterVoteReceipts.js"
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

// 참가자 한 줄과 낮 투표·밤 행동 버튼 묶음 표시
export default function RosterRow({ player, index, items, localPlayerId, rosterSelect }) {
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
    const showActionButtons = !isDead && visibleItems.length > 0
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
                    <Portrait photoSrc={profile.profilePhotoSrc} frameSrc={profile.profileBorderSrc} className="h-11 w-11" />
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
                {isDead ? (
                    <div
                        className="ml-1 flex w-[8.25rem] shrink-0 items-center justify-end"
                        data-roster-death-badge=""
                        aria-label="사망"
                    >
                        <PublicAsset
                            src={MOBILE_ROSTER_DEATH_BADGE_SRC}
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