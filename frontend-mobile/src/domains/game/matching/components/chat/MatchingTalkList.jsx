// 대기방 카톡형 채팅방: 인게임 TalkList와 같은 틀·말풍선 (목록·재판 단추 없음)
import { useRef } from "react"
import { CUSTOM_SCROLLBAR_HIDE_NATIVE_CLASS } from "@/shared/constants/customScrollbarStyles.js"
import { useChatDisplaySettings } from "@m/domains/game/ingame/hooks/chat/useChatDisplaySettings.js"
import { useStickToBottom } from "@m/domains/game/ingame/hooks/talk/useStickToBottom.js"
import { chatFontSize } from "@m/domains/game/ingame/components/chat/chatStyle.js"
import { MOBILE_TALK_CHAT_ASSETS } from "@m/domains/game/ingame/constants/chat/mobileTalkChatAssets.js"
import {
  TALK_CHAT_FRAME_IMAGE_CLASS,
  TALK_CHAT_FRAME_ROOT_CLASS,
  TALK_CHAT_LIST_INSET_CLASS,
} from "@m/domains/game/ingame/constants/chat/mobileTalkChatLayout.js"
import { startsGroup } from "@m/domains/game/ingame/utils/talk/buildTalkFeed.js"
import PublicAsset from "@/shared/ui/PublicAsset.jsx"
import SystemLine from "@m/domains/game/ingame/components/talk/SystemLine.jsx"
import TalkBubble from "@m/domains/game/ingame/components/talk/TalkBubble.jsx"
import { useMatchingTalkFeed } from "../../hooks/useMatchingTalkFeed.js"

const SCROLL_CLASS =
  `relative min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain px-0 pb-1 ${CUSTOM_SCROLLBAR_HIDE_NATIVE_CLASS}`

const NEW_BUTTON_CLASS =
  "absolute bottom-2 left-1/2 z-10 h-11 -translate-x-1/2 cursor-pointer rounded-full border border-[#b08a4a]/70 bg-black/80 px-3 text-[0.72rem] text-[#f3dcb0] shadow-[0_2px_8px_rgba(0,0,0,0.6)]"

function StatusLine({ status, error }) {
  const text = error ?? (status === "sending" ? "전송 중" : null)
  if (!text) return null
  return (
    <p className="shrink-0 truncate px-3 pb-1 text-center text-[0.7rem] text-[#ffd2c2]" role={error ? "alert" : "status"}>
      {text}
    </p>
  )
}

export default function MatchingTalkList({ messages = [], status = null, error = null, className = "" }) {
  const scrollRef = useRef(null)
  const { lines, getPlayerById, sessionPlayers } = useMatchingTalkFeed(messages)
  const { textScale, showTime } = useChatDisplaySettings()
  const { unseen, scrollToBottom } = useStickToBottom(scrollRef, lines)

  return (
    <section
      aria-label="채팅"
      className={`${TALK_CHAT_FRAME_ROOT_CLASS} ${className}`.trim()}
      data-talk-list=""
      data-matching-talk-list=""
    >
      <PublicAsset src={MOBILE_TALK_CHAT_ASSETS.frame} alt="" className={TALK_CHAT_FRAME_IMAGE_CLASS} />
      <div className={TALK_CHAT_LIST_INSET_CLASS}>
        <div ref={scrollRef} className={SCROLL_CLASS} style={{ fontSize: chatFontSize(textScale, 0.95) }}>
          <ul role="log" aria-label="채팅 내역" className="flex min-h-full flex-col justify-end">
            {lines.map((line, index) => {
              if (line.kind === "system") return <SystemLine key={line.id} text={line.text} />
              const player = line.playerId ? getPlayerById(line.playerId) : null
              const playerIndex = line.playerId
                ? sessionPlayers.findIndex((entry) => entry.id === line.playerId)
                : 0
              return (
                <TalkBubble
                  key={line.id}
                  line={line}
                  groupStart={startsGroup(line, lines[index - 1])}
                  player={player}
                  playerIndex={playerIndex >= 0 ? playerIndex : 0}
                  themeColor={null}
                  showTime={showTime}
                />
              )
            })}
          </ul>
        </div>
        {unseen ? (
          <button type="button" className={NEW_BUTTON_CLASS} onClick={scrollToBottom}>
            새 메시지 ↓
          </button>
        ) : null}
        <StatusLine status={status} error={error} />
      </div>
    </section>
  )
}