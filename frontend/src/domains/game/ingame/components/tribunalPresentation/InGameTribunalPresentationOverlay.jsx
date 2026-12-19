// 재판 연출 창: 피고 카드·투표 버튼 먼저, 잠시 뒤 옆에 채팅 열림
// 재판 연출 문지기(Gate)·재판 연출 미리보기 화면이 사용
import { AnimatePresence, motion, useReducedMotion } from "framer-motion"
import { useEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { TRIBUNAL_PRESENTATION_FIXED_CLASS } from "../../constants/tribunalPresentation/ingameTribunalPresentationLayer.js"
import { useInGameModalLayer } from "../../hooks/useInGameModalLayer.js"
import PublicAsset from "@/shared/ui/PublicAsset"
import {
  TRIBUNAL_VOTE_GUILTY_LABEL,
  TRIBUNAL_VOTE_NOT_GUILTY_LABEL,
} from "../../constants/actions/ingameActionPanel.js"
import { PLAYER_CARD_OVERLAY_ASSETS } from "../../constants/board/ingamePlayerCardOverlayAssets.js"
import {
  ACTION_BTN_CLASS,
  ACTION_BTN_IMG_CLASS,
  ACTION_BTN_LABEL_CLASS,
  ACTIONS_CLASS,
  BACKDROP_CLASS,
  CARD_WRAP_CLASS,
  CHAT_WRAP_CLASS,
  CLUSTER_CLASS,
  INTRO_HOLD_MS,
  LEFT_COLUMN_CLASS,
  NOTICE_CLASS,
  STAGE_CLASS,
  TRIBUNAL_DISMISS_ROW_CLASS,
  TRIBUNAL_SHEET_DISMISS_LABEL,
} from "../../constants/tribunalPresentation/ingameTribunalPresentationLayout.js"
import {
  BACKDROP_MOTION,
  BTN_MOTION,
  CARD_MOTION,
  CHAT_MOTION,
} from "../../constants/tribunalPresentation/ingameTribunalPresentationMotion.js"
import InGamePlayerCard from "../board/InGamePlayerCard.jsx"
import InGameTribunalPresentationChatPanel from "./InGameTribunalPresentationChatPanel.jsx"

// 유죄·무죄 그림 버튼 하나, 나타나는 늦춤은 motionDelay
function TribunalVoteButton({ label, assetSrc, disabled, onClick, motionDelay }) {
  const reduceMotion = useReducedMotion()

  return (
    <motion.button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={`${ACTION_BTN_CLASS} outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f3d28d]`}
      variants={BTN_MOTION}
      initial={reduceMotion ? false : "hidden"}
      animate={reduceMotion ? undefined : "visible"}
      custom={motionDelay}
    >
      <PublicAsset src={assetSrc} alt="" className={ACTION_BTN_IMG_CLASS} />
      <span className={ACTION_BTN_LABEL_CLASS}>{label}</span>
    </motion.button>
  )
}

// 처음엔 채팅 없이(intro), 정한 시간 뒤 채팅 열림(split)
export default function InGameTribunalPresentationOverlay({
  open = false,
  defendant = null,
  showVoteButtons = false,
  noticeText = null,
  voteButtonsEnabled = false,
  voteSubmitting = false,
  onVoteGuilty,
  onVoteNotGuilty,
  chatProps = null,
  showEmbeddedPhaseTimer = false,
  embeddedPhaseTimerStatusLabel = null,
  embeddedPhaseTimerRemainingRatio = 0,
  embeddedPhaseTimerRemainingSec = null,
  onClose = null,
}) {
  const reduceMotion = useReducedMotion()
  // 연출 동안 초점을 창 안으로 옮기고 가둠 (아래 화면은 잠겨 있음, Esc로는 안 닫힘)
  const shellRef = useRef(null)
  useInGameModalLayer({ open: open && Boolean(defendant), containerRef: shellRef, onClose: null })
  // 열린 연출 열쇠(피고 id), 채팅을 연 열쇠 (열쇠가 다르면 intro)
  const layoutKey = open ? `${defendant?.id ?? ""}` : null
  const [splitKey, setSplitKey] = useState(null)

  // 닫히면 채팅 연 기록 지움 (다시 열면 intro부터)
  if (layoutKey === null && splitKey !== null) setSplitKey(null)

  // 열릴 때·피고 바뀔 때 정한 시간 뒤 채팅 열기, 움직임 줄이기면 기다리지 않음
  useEffect(() => {
    if (layoutKey === null || reduceMotion) return undefined
    const timer = window.setTimeout(() => {
      setSplitKey(layoutKey)
    }, INTRO_HOLD_MS)
    return () => window.clearTimeout(timer)
  }, [layoutKey, reduceMotion])

  const layoutPhase = layoutKey !== null && (reduceMotion || splitKey === layoutKey) ? "split" : "intro"

  // 피고 없으면 안 그림
  if (!defendant) return null

  // 채팅은 split 단계이고 채팅 값 있을 때만
  const showChat = layoutPhase === "split" && chatProps

  const canClose = typeof onClose === "function"

  // 투표 버튼 못 보이면 대신 안내 문구 (판정은 표가 다 차면 서버가 5초 뒤 함)
  return createPortal(
    <AnimatePresence>
      {open ? (
        <div
          ref={shellRef}
          tabIndex={-1}
          className={`${TRIBUNAL_PRESENTATION_FIXED_CLASS} pointer-events-auto`}
          role="dialog"
          aria-modal="true"
          aria-label="재판"
          data-ingame-tribunal-presentation=""
          data-testid="tribunal-presentation-sheet"
          data-ingame-tribunal-layout={layoutPhase}
        >
          {canClose ? (
            <motion.button
              type="button"
              aria-label={TRIBUNAL_SHEET_DISMISS_LABEL}
              data-testid="tribunal-presentation-dismiss"
              className="absolute inset-0 z-0 cursor-pointer border-0 bg-black/62 p-0"
              variants={BACKDROP_MOTION}
              initial={reduceMotion ? false : "hidden"}
              animate={reduceMotion ? undefined : "visible"}
              exit="hidden"
              onClick={onClose}
              data-sfx-kind="ui-cancel"
            />
          ) : (
            <motion.div
              className={BACKDROP_CLASS}
              variants={BACKDROP_MOTION}
              initial={reduceMotion ? false : "hidden"}
              animate={reduceMotion ? undefined : "visible"}
              exit="hidden"
              aria-hidden="true"
            />
          )}

          <div className={`${STAGE_CLASS} z-10`}>
            <div className={TRIBUNAL_DISMISS_ROW_CLASS}>
              <div className={`${CLUSTER_CLASS} pointer-events-none`}>
              <div className={`${LEFT_COLUMN_CLASS} pointer-events-none`}>
                <motion.div
                  className={`${CARD_WRAP_CLASS} pointer-events-none`}
                  variants={CARD_MOTION}
                  initial={reduceMotion ? false : "hidden"}
                  animate={reduceMotion ? undefined : "visible"}
                >
                  <InGamePlayerCard
                    portraitSrc={defendant.portraitSrc}
                    frameSrc={defendant.frameSrc}
                    nickname={defendant.nickname}
                    status={defendant.status}
                    theme={defendant.theme}
                    plainNickname
                    className="w-full"
                  />
                </motion.div>

                {showVoteButtons ? (
                  <motion.div
                    className={`${ACTIONS_CLASS} pointer-events-auto`}
                    initial={reduceMotion ? false : { opacity: 0 }}
                    animate={reduceMotion ? undefined : { opacity: 1 }}
                    transition={{ delay: reduceMotion ? 0 : 0.12, duration: 0.18 }}
                  >
                    <TribunalVoteButton
                      label={TRIBUNAL_VOTE_GUILTY_LABEL}
                      assetSrc={PLAYER_CARD_OVERLAY_ASSETS.cancelButton}
                      disabled={!voteButtonsEnabled || voteSubmitting}
                      onClick={() => onVoteGuilty?.()}
                      motionDelay={0.16}
                    />
                    <TribunalVoteButton
                      label={TRIBUNAL_VOTE_NOT_GUILTY_LABEL}
                      assetSrc={PLAYER_CARD_OVERLAY_ASSETS.confirmButton}
                      disabled={!voteButtonsEnabled || voteSubmitting}
                      onClick={() => onVoteNotGuilty?.()}
                      motionDelay={0.28}
                    />
                  </motion.div>
                ) : null}
                {!showVoteButtons && noticeText ? (
                  <p className={NOTICE_CLASS}>
                    {noticeText}
                  </p>
                ) : null}
              </div>

              <AnimatePresence>
                {showChat ? (
                  <motion.div
                    key="tribunal-chat"
                    className={CHAT_WRAP_CLASS}
                    variants={CHAT_MOTION}
                    initial={reduceMotion ? false : "hidden"}
                    animate={reduceMotion ? undefined : "visible"}
                    exit="hidden"
                  >
                    <InGameTribunalPresentationChatPanel
                      {...chatProps}
                      showEmbeddedPhaseTimer={showEmbeddedPhaseTimer}
                      embeddedPhaseTimerStatusLabel={embeddedPhaseTimerStatusLabel}
                      embeddedPhaseTimerRemainingRatio={embeddedPhaseTimerRemainingRatio}
                      embeddedPhaseTimerRemainingSec={embeddedPhaseTimerRemainingSec}
                    />
                  </motion.div>
                ) : null}
              </AnimatePresence>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </AnimatePresence>,
    document.body,
  )
}
