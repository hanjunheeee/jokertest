// 재판(최후의 변론) 화면 값: 피고·유무죄·안내·거절 사유 (데스크톱 TribunalGate와 같은 판단)
// TribunalGate(가로), TalkLayout 시트(세로 카톡형)가 씀
import { useContext, useMemo } from "react"
import { InGameActionContext } from "@/domains/game/ingame/context/InGameActionContext.jsx"
import { InGamePlayerSessionContext } from "@/domains/game/ingame/components/InGamePlayerSessionContext.js"
import { useInGameStore } from "@/domains/game/ingame/store/ingameStore.js"
import { resolveInGameTribunalPresentationNotice } from "@/domains/game/ingame/utils/resolveInGameTribunalPresentationNotice.js"
import { resolveTribunalDefendant } from "@/domains/game/ingame/utils/resolveTribunalDefendant.js"

// 피고 정보·유무죄 단추·안내 문구·표 거절 사유 묶음 반환
export function useTribunalPresentation() {
    const ctx = useContext(InGameActionContext)
    const session = useContext(InGamePlayerSessionContext)
    const getPlayerById = session?.getPlayerById ?? null
    const phase = useInGameStore((s) => s.state?.phase ?? null)
    const defendantUuid = useInGameStore((s) => s.state?.tribunal?.defendantUuid ?? null)
    const resolved = useInGameStore((s) => s.state?.tribunal?.resolved === true)
    const rosterPlayers = useInGameStore((s) => s.state?.players ?? null)

    const active = phase === "TRIBUNAL" && Boolean(defendantUuid) && !resolved

    const defendant = useMemo(
        () => resolveTribunalDefendant(defendantUuid, { getPlayerById, rosterPlayers }),
        [defendantUuid, getPlayerById, rosterPlayers],
    )

    const hasSubmitted = ctx?.tribunalVoteHasSubmitted === true
    const showVoteButtons = Boolean(
        ctx && !ctx.tribunalVoteIsDefendant && ctx.tribunalVoteAlive !== false
        && !hasSubmitted && ctx.tribunalVoteStatus !== "submitted",
    )
    const noticeText = showVoteButtons
        ? null
        : resolveInGameTribunalPresentationNotice({
            isDefendant: ctx?.tribunalVoteIsDefendant === true,
            alive: ctx?.tribunalVoteAlive !== false,
            hasSubmitted,
            status: ctx?.tribunalVoteStatus ?? "idle",
        })
    const rawVoteError = ctx?.tribunalVoteError
    const voteErrorText =
        ctx?.tribunalVoteStatus !== "submitting" && typeof rawVoteError === "string" && rawVoteError.trim().length > 0
            ? rawVoteError
            : null

    return {
        active,
        defendant,
        showVoteButtons,
        noticeText,
        voteErrorText,
        voteButtonsEnabled: Boolean(ctx?.tribunalVoteControlsEnabled),
        voteSubmitting: ctx?.tribunalVoteStatus === "submitting",
        onVoteGuilty: () => ctx?.submitTribunalVote?.("GUILTY"),
        onVoteNotGuilty: () => ctx?.submitTribunalVote?.("NOT_GUILTY"),
    }
}