// 채팅 메시지 한 줄: 시각·보낸 사람·글, 설정 따라 시각·닉네임 색·글자 크기
// 채팅 메시지 목록(InGameChatMessageList)이 사용
import {
  getInGameChatMessageBodyClass,
  getInGameChatMessageSenderClass,
  getInGameChatMessageTimeClass,
  getInGameChatTextScaleStyle,
  MSG_ROW_CLASS,
} from "../../constants/chat/ingameChatLayout.js"
import {
  INGAME_SETTING_CHAT_CHECKBOXES,
  INGAME_SETTING_CHAT_SLIDER,
} from "../../constants/controls/ingameSetting/ingameSettingData.js"
import { useSettingsStore } from "../../../../settings/store/settingsStore.js"
import { useInGamePlayerSessionContext } from "../InGamePlayerSessionContext.js"
import { useChatVariant } from "./InGameChatVariantContext.jsx"
import { selectNicknameColorEnabled } from "./resolveInGameChatPlayerColor.js"
import {
  PLAYER_LIST_NICKNAME_CLASS,
  resolveTribunalChatNicknameStyle,
} from "../../utils/chatNameBand.js"
import { REPORT_COPY } from "@/domains/report/constants/reportCopy.js"

// 줄 끝 작은 신고 글씨 단추 (시각 글자 모양, 밑줄로 누르는 곳 표시)
const REPORT_BTN_CLASS =
  "ml-[0.25em] cursor-pointer border-0 bg-transparent p-0 underline underline-offset-2 opacity-70 hover:opacity-100 focus-visible:opacity-100 disabled:cursor-default disabled:no-underline disabled:opacity-50"

// 시각 보이기 설정 id와 기본값 (설정 화면 목록 값 그대로)
const SHOW_TIME_SETTING_ID = "show-time"
const SHOW_TIME_DEFAULT_CHECKED =
  INGAME_SETTING_CHAT_CHECKBOXES.find(({ id }) => id === SHOW_TIME_SETTING_ID)?.defaultChecked ??
  false

// 시각 보이기 켜짐 여부 (안 건드렸으면 기본값)
function selectShowTimeEnabled(state) {
  return state.chatChecks?.[SHOW_TIME_SETTING_ID] ?? SHOW_TIME_DEFAULT_CHECKED
}

// 채팅 글자 크기 (없으면 기본값, 입력칸에도 같은 함수 있음)
function selectChatTextSize(state) {
  return state.chatTextSize ?? INGAME_SETTING_CHAT_SLIDER.defaultValue
}

// 받은 시각을 시:분으로, 이상한 값이면 시각 안 보임
function formatChatMessageTime(sentAt) {
  if (!Number.isFinite(sentAt)) return null
  const date = new Date(sentAt)
  if (Number.isNaN(date.getTime())) return null

  const hours = String(date.getHours()).padStart(2, "0")
  const minutes = String(date.getMinutes()).padStart(2, "0")
  return `${hours}:${minutes}`
}

// 이름만 테마 색+그림자 (닉네임 색 설정 끄면 기본색), 죽은 사람 줄은 회색 이름, 말은 늘 기본 글자색
// reportState: 대기방 남의 말만 ready(신고)·done(신고됨), 없으면 단추 없음
export default function InGameChatMessageRow({
  playerId = null,
  senderName,
  text,
  textFieldWidth = 0,
  sentAt = null,
  channel = null,
  reportState = null,
  onReport = null,
  reportButtonClassName = null,
  reportInlineWrapClassName = null,
  reportQuoteTrimClassName = null,
}) {
  const variant = useChatVariant()
  const { getThemeStylesByPlayerId } = useInGamePlayerSessionContext()
  const themeStyles = playerId ? getThemeStylesByPlayerId(playerId) : null

  const nicknameColorEnabled = useSettingsStore(selectNicknameColorEnabled)
  const showTimeEnabled = useSettingsStore(selectShowTimeEnabled)
  const chatTextSize = useSettingsStore(selectChatTextSize)

  const isTribunalChat = variant === "tribunal"
  const nickStyled = resolveTribunalChatNicknameStyle(themeStyles, nicknameColorEnabled, { dead: channel === "DEAD" })

  const chatTextScaleStyle = getInGameChatTextScaleStyle(chatTextSize)

  const formattedTime = showTimeEnabled ? formatChatMessageTime(sentAt) : null

  // 글 최대 너비는 입력칸 너비 기준, 크게 보기·재판 모양은 조금 좁게
  // 크게 보기·재판 틀은 글 칸을 조금 좁힘, 칸 너비 모르면 0
  const narrowsInFrame = variant === "closeup" || variant === "tribunal"
  let messageMaxWidth = 0
  if (textFieldWidth > 0) messageMaxWidth = narrowsInFrame ? textFieldWidth * 0.92 : textFieldWidth

  const wrapReportWithQuote = Boolean(
    reportState && onReport && reportButtonClassName && reportInlineWrapClassName && reportQuoteTrimClassName,
  )
  const bodyMaxWidthStyle = messageMaxWidth > 0 ? { maxWidth: messageMaxWidth } : undefined

  const reportButton = reportState && onReport ? (
    <button
      type="button"
      className={reportButtonClassName ?? `${getInGameChatMessageTimeClass(variant)} ${REPORT_BTN_CLASS}`}
      aria-label={`${senderName} 말 ${reportState === "done" ? REPORT_COPY.rowDoneLabel : REPORT_COPY.rowButtonLabel}`}
      disabled={reportState === "done"}
      onClick={onReport}
      data-testid="chat-report-button"
    >
      {reportState === "done" ? REPORT_COPY.rowDoneLabel : REPORT_COPY.rowButtonLabel}
    </button>
  ) : null

  const quote = (
    <span
      className={`${getInGameChatMessageBodyClass(variant)} ${wrapReportWithQuote ? reportQuoteTrimClassName : ""}`.trim()}
      style={wrapReportWithQuote ? undefined : bodyMaxWidthStyle}
    >
      &quot;{text}&quot;
    </span>
  )

  return (
    <li className={MSG_ROW_CLASS} style={chatTextScaleStyle} data-chat-channel={channel ?? undefined}>
      {formattedTime ? (
        <span className={getInGameChatMessageTimeClass(variant)}>{formattedTime}</span>
      ) : null}
      <span className={getInGameChatMessageSenderClass(variant)}>
        {nickStyled ? (
          <span
            className={PLAYER_LIST_NICKNAME_CLASS}
            style={nickStyled.style}
            data-chat-nickname=""
            {...(isTribunalChat ? { "data-tribunal-chat-nickname": "" } : {})}
          >
            {senderName}
          </span>
        ) : senderName}:
      </span>
      {wrapReportWithQuote ? (
        <span className={reportInlineWrapClassName} style={bodyMaxWidthStyle}>
          {quote}
          {reportButton}
        </span>
      ) : (
        <>
          {quote}
          {reportButton}
        </>
      )}
    </li>
  )
}
