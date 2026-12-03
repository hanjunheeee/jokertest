// 사망 뒤 선택 창: 계속 보기·나가기, 나가도 벌 없음 안내와 나가기 진행 안내 (산 사람 나가기 실패 안내도 이 창)
// 인게임 화면이 사용, Esc·배경 누름으로는 안 닫힘 (꼭 골라야 함)
import InGameParchmentModalBase from "../parchment/InGameParchmentModalBase.js"
import InGameParchmentConfirmButton from "../parchment/InGameParchmentConfirmButton.js"
import { PLAYER_CARD_OVERLAY_ASSETS } from "../../constants/board/ingamePlayerCardOverlayAssets.js"
import {
  DEAD_CHOICE_ACTION_BTN_CLASS,
  DEAD_CHOICE_BODY_CLASS,
  DEAD_CHOICE_BUTTON_LABEL_CLASS,
  DEAD_CHOICE_BUTTON_ROW_CLASS,
  DEAD_CHOICE_NOTICE_CLASS,
  DEAD_CHOICE_TITLE_CLASS,
} from "../../constants/parchment/ingameDeadParticipantChoiceLayout.js"
import { selectExitStatusNotice } from "../../utils/exitConfirm.js"

const VARIANT_KEY = "deadParticipantChoice"

// selfDead가 아니면(산 사람 나가기 실패·결과 모름·보내는 중) 사망 글 없이 나가기 안내만
export default function InGameDeadParticipantChoice({ open, selfDead = true, ...props }) {
  if (!open) return null
  return selfDead ? <DeadParticipantChoicePanel {...props} /> : <LeaveNoticePanel {...props} />
}

function LeaveNoticePanel({ onKeepWatching, onRetry, onResolveOutcome, exitStatus = "idle", exitErrorCode = null }) {
  const notice = selectExitStatusNotice(exitStatus, exitErrorCode)
  const busy = exitStatus === "pending"

  return (
    <InGameParchmentModalBase
      variantKey={VARIANT_KEY}
      showConfirm={false}
      dialogLabel="게임 나가기 안내"
    >
      <h2 className={DEAD_CHOICE_TITLE_CLASS}>
        {busy ? "게임에서 나가는 중입니다." : "게임에서 나가지 못했습니다."}
      </h2>
      {notice && !busy ? (
        <p role="status" className={DEAD_CHOICE_NOTICE_CLASS}>
          {notice}
        </p>
      ) : null}
      <div className={DEAD_CHOICE_BUTTON_ROW_CLASS}>
        <InGameParchmentConfirmButton
          className={DEAD_CHOICE_ACTION_BTN_CLASS}
          labelClassName={DEAD_CHOICE_BUTTON_LABEL_CLASS}
          label="게임으로 돌아가기"
          onClick={onKeepWatching}
          disabled={busy}
        />
        {exitStatus === "failed" ? (
          <InGameParchmentConfirmButton
            className={DEAD_CHOICE_ACTION_BTN_CLASS}
            labelClassName={DEAD_CHOICE_BUTTON_LABEL_CLASS}
            label="다시 시도"
            assetSrc={PLAYER_CARD_OVERLAY_ASSETS.cancelButton}
            onClick={onRetry}
          />
        ) : null}
        {exitStatus === "unresolved" ? (
          <InGameParchmentConfirmButton
            className={DEAD_CHOICE_ACTION_BTN_CLASS}
            labelClassName={DEAD_CHOICE_BUTTON_LABEL_CLASS}
            label="나가기 결과 확인"
            assetSrc={PLAYER_CARD_OVERLAY_ASSETS.cancelButton}
            onClick={onResolveOutcome}
          />
        ) : null}
      </div>
    </InGameParchmentModalBase>
  )
}

function DeadParticipantChoicePanel({
  onKeepWatching,
  onLeave,
  onRetry,
  onResolveOutcome,
  exitStatus = "idle",
  exitErrorCode = null,
}) {
  const notice = selectExitStatusNotice(exitStatus, exitErrorCode)
  const busy = exitStatus === "pending"

  return (
    <InGameParchmentModalBase variantKey={VARIANT_KEY} showConfirm={false}>
      <h2 className={DEAD_CHOICE_TITLE_CLASS}>당신은 사망했습니다.</h2>
      <p className={DEAD_CHOICE_BODY_CLASS}>
        남은 경기를 계속 지켜보거나, 지금 게임에서 나갈 수 있습니다.
      </p>
      {exitStatus === "idle" ? (
        <p className={DEAD_CHOICE_BODY_CLASS}>
          사망한 뒤라 나가도 탈주가 아니며, 골드는 판이 끝나면 그대로 받습니다.
        </p>
      ) : null}
      {notice ? (
        <p role="status" className={DEAD_CHOICE_NOTICE_CLASS}>
          {notice}
        </p>
      ) : null}
      <div className={DEAD_CHOICE_BUTTON_ROW_CLASS}>
        <InGameParchmentConfirmButton
          className={DEAD_CHOICE_ACTION_BTN_CLASS}
          labelClassName={DEAD_CHOICE_BUTTON_LABEL_CLASS}
          label="관전 계속하기"
          onClick={onKeepWatching}
          disabled={busy}
        />
        <InGameParchmentConfirmButton
          className={DEAD_CHOICE_ACTION_BTN_CLASS}
          labelClassName={DEAD_CHOICE_BUTTON_LABEL_CLASS}
          label="게임 나가기"
          assetSrc={PLAYER_CARD_OVERLAY_ASSETS.cancelButton}
          data-sfx-owner="explicit"
          onClick={onLeave}
          disabled={busy}
        />
        {exitStatus === "failed" ? (
          <InGameParchmentConfirmButton
            className={DEAD_CHOICE_ACTION_BTN_CLASS}
            labelClassName={DEAD_CHOICE_BUTTON_LABEL_CLASS}
            label="다시 시도"
            assetSrc={PLAYER_CARD_OVERLAY_ASSETS.cancelButton}
            onClick={onRetry}
          />
        ) : null}
        {exitStatus === "unresolved" ? (
          <InGameParchmentConfirmButton
            className={DEAD_CHOICE_ACTION_BTN_CLASS}
            labelClassName={DEAD_CHOICE_BUTTON_LABEL_CLASS}
            label="나가기 결과 확인"
            assetSrc={PLAYER_CARD_OVERLAY_ASSETS.cancelButton}
            onClick={onResolveOutcome}
          />
        ) : null}
      </div>
    </InGameParchmentModalBase>
  )
}