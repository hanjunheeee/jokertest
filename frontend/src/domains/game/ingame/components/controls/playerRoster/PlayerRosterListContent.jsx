// 플레이어 목록 옆 창 내용 (모바일 PlayerRosterSheet와 같은 항목·행동)
// PlayerRosterPanel이 씀
import { useContext, useMemo, useRef } from "react"
import { InGameActionContext } from "../../../context/InGameActionContext.jsx"
import { INGAME_DAY_PHASES } from "../../../utils/dayPhase.js"
import { useInGamePlayerSessionContext } from "../../InGamePlayerSessionContext.js"
import { useInGamePlayerCardMenu } from "../../../hooks/useInGamePlayerCardMenu.js"
import {
  SCROLL_CLASS,
  SCROLL_WRAP_CLASS,
} from "../../../constants/controls/playerRecordList/ingamePlayerRecordListLayout.js"
import SidePanelHeader from "../SidePanelHeader.jsx"
import PlayerRosterRow from "../../roster/PlayerRosterRow.jsx"
import Scrollbar from "@/shared/ui/Scrollbar.jsx"

const NIGHT_ROSTER_TITLE = "직업행동"

function rosterSubtitle(ctx) {
  const phase = ctx?.gameState?.phase
  if (ctx?.isNightTurnActor) {
    return "대상을 고르세요."
  }
  if (phase === "DAY" && ctx?.dayPhase === INGAME_DAY_PHASES.VOTE) {
    return "투표할 플레이어를 고르세요."
  }
  if (phase === "TRIBUNAL") {
    return "재판 행동 대상입니다."
  }
  return "현재 참가자 목록입니다."
}

function rosterTitle(ctx) {
  if (ctx?.gameState?.phase === "NIGHT") return NIGHT_ROSTER_TITLE
  return "플레이어 목록"
}

export default function PlayerRosterListContent() {
  const scrollRef = useRef(null)
  const { players, localPlayerId } = useInGamePlayerSessionContext()
  const ctx = useContext(InGameActionContext)
  const { getItems, runRosterSelect } = useInGamePlayerCardMenu()
  const title = useMemo(() => rosterTitle(ctx), [ctx])
  const subtitle = useMemo(() => rosterSubtitle(ctx), [ctx])

  return (
    <div className="flex h-full min-h-0 flex-col" data-testid="player-roster-sheet">
      <SidePanelHeader title={title} subtitle={subtitle} />

      <div className={SCROLL_WRAP_CLASS}>
        <ul
          ref={scrollRef}
          className={SCROLL_CLASS}
          aria-label="참가자 목록"
        >
          {players.map((player, index) => (
            <PlayerRosterRow
              key={player.id}
              player={player}
              index={index}
              items={getItems(player.id)}
              localPlayerId={localPlayerId}
              rosterSelect={runRosterSelect}
            />
          ))}
        </ul>

        <Scrollbar scrollRef={scrollRef} />
      </div>
    </div>
  )
}