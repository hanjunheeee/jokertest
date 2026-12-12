// 대기방 채팅 시트: 어두운 덮개 + 화면 가운데 카톡형 채팅 틀, 그 아래 입력줄(인게임 폰 세로와 같음)
import { createPortal } from "react-dom"
import { AnimatePresence, motion } from "framer-motion"
import { PANEL_TRANSITION } from "@/domains/game/ingame/constants/chat/ingameChatCloseupLayout.js"
import { INGAME_CHAT_ASSETS } from "@/domains/game/ingame/constants/chat/ingameChatAssets.js"
import PublicAsset from "@/shared/ui/PublicAsset.jsx"
import { useKeyboardInset } from "@m/domains/game/ingame/hooks/chat/useKeyboardInset.js"
import Composer from "@m/domains/game/ingame/components/chat/Composer.jsx"
import { useDialogFocus } from "@m/shared/hooks/useDialogFocus.js"
import { useEscapeClose } from "@m/shared/hooks/useEscapeClose.js"
import {
  MATCHING_CHAT_SHEET_COMPOSER_WRAP_CLASS,
  MATCHING_CHAT_SHEET_FRAME_CLASS,
  MATCHING_CHAT_SHEET_BACKDROP_CLASS,
  MATCHING_CHAT_SHEET_STACK_CLASS,
  MATCHING_CHAT_SHEET_WRAP_CLASS,
} from "../../constants/matchingChatSheetLayout.js"
import MatchingTalkList from "./MatchingTalkList.jsx"

export default function MatchingChatSheet({
  open,
  onClose,
  draft,
  messages,
  onDraftChange,
  onSend,
  status = null,
  error = null,
  onReportMessage = null,
}) {
  const keyboardInset = useKeyboardInset()
  const focusRef = useDialogFocus()

  useEscapeClose(open, onClose, { sfx: true })

  if (typeof document === "undefined" || !document.body) return null

  const wrapStyle = keyboardInset > 0
    ? { paddingBottom: `calc(max(0.6rem, env(safe-area-inset-bottom, 0px)) + ${keyboardInset}px)` }
    : undefined

  return createPortal(
    <AnimatePresence>
      {open ? (
        <>
          <motion.button
            key="matching-chat-backdrop"
            type="button"
            aria-label="채팅 닫기"
            className={MATCHING_CHAT_SHEET_BACKDROP_CLASS}
            data-sfx-kind="ui-cancel"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={PANEL_TRANSITION}
            onClick={onClose}
          />
          <div key="matching-chat-wrap" className={MATCHING_CHAT_SHEET_WRAP_CLASS} style={wrapStyle}>
            <motion.div
              key="matching-chat-panel"
              ref={focusRef}
              role="dialog"
              aria-modal="true"
              aria-label="대기방 채팅"
              data-testid="matching-chat-sheet"
              className={MATCHING_CHAT_SHEET_STACK_CLASS}
              initial={{ opacity: 0, y: 28 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 20 }}
              transition={PANEL_TRANSITION}
              onClick={(event) => event.stopPropagation()}
            >
              <button
                type="button"
                aria-label="채팅 닫기"
                onClick={onClose}
                data-sfx-kind="ui-cancel"
                className="absolute -top-1 -right-1 z-[3] block w-[3rem] cursor-pointer border-0 bg-transparent p-0 leading-none transition-transform duration-200 ease-out active:scale-[0.99]"
              >
                <PublicAsset src={INGAME_CHAT_ASSETS.closeButton} alt="" className="block h-auto w-full select-none" />
              </button>
              <MatchingTalkList
                messages={messages}
                status={status}
                error={error}
                className={MATCHING_CHAT_SHEET_FRAME_CLASS}
                onReportMessage={onReportMessage}
              />
              <div className={MATCHING_CHAT_SHEET_COMPOSER_WRAP_CLASS}>
                <Composer
                  variant="talk"
                  draft={draft}
                  onDraftChange={onDraftChange}
                  onSend={onSend}
                  status={status}
                  error={error}
                  withStatus={false}
                  lift
                />
              </div>
            </motion.div>
          </div>
        </>
      ) : null}
    </AnimatePresence>,
    document.body,
  )
}