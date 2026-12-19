// 재판 연출 문지기: 입장 연출 → 시간바 단추로 시트 열기·닫기, 표 거절 까닭 글도 띄움
import { useContext } from "react"
import { InGameActionContext } from "../../context/InGameActionContext.jsx"
import { useInGameTribunalUi } from "../../context/InGameTribunalUiContext.jsx"
import { useInGameChatSessionContext } from "../chat/InGameChatSessionContext.js"
import { useInGameStore } from "../../store/ingameStore.js"
import { NOTICE_CLASS } from "../../constants/tribunalPresentation/ingameTribunalPresentationLayout.js"
import { INGAME_CHAT_USE_UNIFIED_PANEL } from "../../constants/chat/ingameChatAssets.js"
import { useTurnProgress } from "../../hooks/timebar/useTurnProgress.js"
import { resolveInGameTribunalPresentationNotice } from "../../utils/resolveInGameTribunalPresentationNotice.js"
import { selectInGameTimebarStatusLabel } from "../../utils/selectInGameTimebarStatusMessage.js"
import { selectInGameTimebarPhaseDeadline } from "../../utils/timebar/phaseDeadline.js"
import InGameTribunalPresentationOverlay from "./InGameTribunalPresentationOverlay.jsx"
import InGameTribunalTalkPresentation from "./InGameTribunalTalkPresentation.jsx"

const VOTE_ERROR_WRAP_CLASS = "pointer-events-none absolute inset-x-0 top-[8%] z-[57] flex justify-center px-4"
const VOTE_ERROR_TEXT_CLASS = `${NOTICE_CLASS} max-w-[min(32rem,90%)] rounded-md bg-black/70 px-4 py-2`

export default function InGameTribunalPresentationGate() {
  const ctx = useContext(InGameActionContext)
  const tribunalUi = useInGameTribunalUi()
  const defendant = tribunalUi?.defendant ?? null
  const active = tribunalUi?.active === true

  const tribunalVoteHasSubmitted = ctx?.tribunalVoteHasSubmitted === true

  const showVoteButtons = Boolean(
    ctx
    && !ctx.tribunalVoteIsDefendant
    && ctx.tribunalVoteAlive !== false
    && !tribunalVoteHasSubmitted
    && ctx.tribunalVoteStatus !== "submitted",
  )

  const noticeText = showVoteButtons
    ? null
    : resolveInGameTribunalPresentationNotice({
      isDefendant: ctx?.tribunalVoteIsDefendant === true,
      alive: ctx?.tribunalVoteAlive !== false,
      hasSubmitted: tribunalVoteHasSubmitted,
      status: ctx?.tribunalVoteStatus ?? "idle",
    })

  const voteButtonsEnabled = Boolean(ctx?.tribunalVoteControlsEnabled)

  const voteErrorText = ctx?.tribunalVoteStatus !== "submitting"
    && typeof ctx?.tribunalVoteError === "string"
    && ctx.tribunalVoteError.trim().length > 0
    ? ctx.tribunalVoteError
    : null

  const chatProps = useInGameChatSessionContext()
  const gameState = useInGameStore((s) => s.state ?? null)
  const phaseTurnDeadline = useInGameStore((s) => selectInGameTimebarPhaseDeadline(s.state ?? null))
  const timebarStatusLabel = selectInGameTimebarStatusLabel(gameState)
  const sheetOpen = tribunalUi?.tribunalSheetOpen === true
  const { remainingRatio, remainingSec } = useTurnProgress(sheetOpen ? phaseTurnDeadline : null)
  const showEmbeddedPhaseTimer =
    INGAME_CHAT_USE_UNIFIED_PANEL
    && typeof timebarStatusLabel === "string"
    && timebarStatusLabel.length > 0

  if (!active || !defendant || !tribunalUi) return null

  return (
    <>
      <InGameTribunalTalkPresentation
        open={tribunalUi.tribunalIntroOpen}
        onDismiss={tribunalUi.dismissTribunalIntro}
        defendant={defendant}
      />
      <InGameTribunalPresentationOverlay
        open={sheetOpen}
        onClose={tribunalUi.closeTribunalSheet}
        defendant={defendant}
        showVoteButtons={showVoteButtons}
        noticeText={noticeText}
        voteButtonsEnabled={voteButtonsEnabled}
        voteSubmitting={ctx?.tribunalVoteStatus === "submitting"}
        onVoteGuilty={() => ctx?.submitTribunalVote?.("GUILTY")}
        onVoteNotGuilty={() => ctx?.submitTribunalVote?.("NOT_GUILTY")}
        chatProps={chatProps}
        showEmbeddedPhaseTimer={showEmbeddedPhaseTimer}
        embeddedPhaseTimerStatusLabel={timebarStatusLabel}
        embeddedPhaseTimerRemainingRatio={remainingRatio}
        embeddedPhaseTimerRemainingSec={remainingSec}
      />
      {voteErrorText ? (
        <div className={VOTE_ERROR_WRAP_CLASS}>
          <p role="alert" className={VOTE_ERROR_TEXT_CLASS} data-ingame-tribunal-vote-error="">
            {voteErrorText}
          </p>
        </div>
      ) : null}
    </>
  )
}