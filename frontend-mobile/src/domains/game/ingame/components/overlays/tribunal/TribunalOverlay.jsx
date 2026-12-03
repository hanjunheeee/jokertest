// 재판 연출 창: 피고 카드·유무죄 버튼이 먼저 크게, 잠시 뒤 카드가 위로 줄고 아래에 최후의 반론 채팅
// 재판 문지기(TribunalGate)·재판 미리보기 화면이 씀 (세로: 위 카드 + 아래 채팅, 가로 폰: 왼쪽 카드 + 오른쪽 채팅, 덮개 짙기·움직임은 데스크톱 값)
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from "framer-motion"
import {
    BACKDROP_MOTION,
    CARD_MOTION,
    CHAT_MOTION,
    SPLIT_TRANSITION,
} from "@/domains/game/ingame/constants/tribunalPresentation/ingameTribunalPresentationMotion.js"
import { useHudInset } from "../../../hooks/overlays/useHudInset.js"
import { useTribunalIntro } from "../../../hooks/overlays/useTribunalIntro.js"
import DefendantCard from "./DefendantCard.jsx"
import TribunalChat from "./TribunalChat.jsx"
import TribunalActions from "./TribunalActions.jsx"
import { TRIBUNAL_PRESENTATION_FIXED_CLASS } from "@m/domains/game/ingame/constants/tribunalPresentationLayer.js"
import { useKeyboardInset } from "@m/domains/game/ingame/hooks/chat/useKeyboardInset.js"

// intro는 카드 가운데 크게, split은 세로면 위 줄(카드 왼쪽·버튼 오른쪽), 가로 폰이면 왼쪽 칸
// 무대 래퍼는 absolute inset-0으로 fixed 겹침 전체를 채움 (relative+absolute 혼용 시 세로 연출이 화면 아래에서 재생되는 문제)
const STAGE_FRAME_CLASS = "absolute inset-0 flex min-h-0 flex-col overflow-hidden"
const STAGE_INTRO_CLASS = "flex flex-1 flex-col items-center justify-center gap-4 px-4"
const STAGE_SPLIT_CLASS =
    "relative mx-auto flex min-h-0 flex-1 w-full flex-col gap-3 px-3 pb-3 pt-2 land:flex-row land:items-stretch md:max-w-[46rem] md:px-8 md:pb-6"
const STAGE_CLASS = {
    intro: STAGE_INTRO_CLASS,
    split: STAGE_SPLIT_CLASS,
}
const TOP_CLASS = {
    intro: "flex w-full flex-col items-center gap-4",
    split: "flex w-full shrink-0 flex-row items-center gap-3 land:w-[34%] land:min-h-0 land:flex-col land:justify-center-safe land:overflow-y-auto md:justify-center",
}
const CARD_CLASS = {
    intro: "w-[min(56vw,16rem,36svh)] land:w-[min(26vw,46svh)]",
    split: "w-[min(30vw,8.5rem)] shrink-0 md:w-[11rem] land:w-[min(20vw,34svh)]",
}

// 연출 판 위아래 여백
// 위: 위 줄·진행 바 아래부터 그림 (데스크톱처럼 덮개 너머로 보이게), 잴 칸 없으면 safe area 여백 그대로
// 아래: iOS는 키보드가 떠도 화면이 안 줄어 반론 입력칸이 가려짐 → 가려진 높이만큼 비움 (안드로이드는 0)
function useStageInsetStyle() {
    const hudInset = useHudInset()
    const keyboardInset = useKeyboardInset()
    return {
        ...(hudInset > 0 ? { paddingTop: hudInset } : null),
        ...(keyboardInset > 0 ? { paddingBottom: keyboardInset } : null),
    }
}

// 투표 버튼 못 보이면 안내 문구, 판정 버튼은 글자 받았을 때만
export default function TribunalOverlay({
    defendant,
    showVoteButtons = false,
    noticeText = null,
    voteButtonsEnabled = false,
    voteSubmitting = false,
    onVoteGuilty,
    onVoteNotGuilty,
    chatProps = null,
    devResolveLabel = null,
    devResolveEnabled = false,
    onDevResolve = null,
}) {
    const reduced = useReducedMotion()
    const layoutPhase = useTribunalIntro(defendant?.id ?? null)
    const insetStyle = useStageInsetStyle()
    if (!defendant) return null

    const showChat = layoutPhase === "split" && chatProps
    const layoutTransition = reduced ? { duration: 0 } : SPLIT_TRANSITION

    return (
        <div
            className={TRIBUNAL_PRESENTATION_FIXED_CLASS}
            role="presentation"
            data-ingame-tribunal-presentation=""
            data-ingame-tribunal-layout={layoutPhase}
            style={insetStyle}
        >
            <motion.div
                className="absolute inset-0 bg-black/62"
                variants={BACKDROP_MOTION}
                initial={reduced ? false : "hidden"}
                animate={reduced ? undefined : "visible"}
                aria-hidden="true"
            />
            <LayoutGroup>
                <div className={STAGE_FRAME_CLASS}>
                <div className={STAGE_CLASS[layoutPhase]}>
                    <motion.div layout transition={layoutTransition} className={TOP_CLASS[layoutPhase]}>
                        <motion.div layout transition={layoutTransition} className={CARD_CLASS[layoutPhase]}>
                            <motion.div
                                variants={CARD_MOTION}
                                initial={reduced ? false : "hidden"}
                                animate={reduced ? undefined : "visible"}
                            >
                                <DefendantCard defendant={defendant} className="w-full" />
                            </motion.div>
                        </motion.div>

                        <motion.div layout transition={layoutTransition} className="flex min-w-0 flex-1 flex-col items-center justify-center gap-3 self-stretch">
                            <TribunalActions
                                showVoteButtons={showVoteButtons}
                                noticeText={noticeText}
                                voteDisabled={!voteButtonsEnabled || voteSubmitting}
                                onVoteGuilty={onVoteGuilty}
                                onVoteNotGuilty={onVoteNotGuilty}
                                devResolveLabel={devResolveLabel}
                                devResolveEnabled={devResolveEnabled}
                                onDevResolve={onDevResolve}
                            />
                        </motion.div>
                    </motion.div>

                    <AnimatePresence>
                        {showChat ? (
                            <motion.div
                                key="tribunal-chat"
                                className="flex min-h-0 flex-1 flex-col"
                                variants={CHAT_MOTION}
                                initial={reduced ? false : "hidden"}
                                animate={reduced ? undefined : "visible"}
                                exit="hidden"
                            >
                                <TribunalChat {...chatProps} />
                            </motion.div>
                        ) : null}
                    </AnimatePresence>
                </div>
                </div>
            </LayoutGroup>
        </div>
    )
}
