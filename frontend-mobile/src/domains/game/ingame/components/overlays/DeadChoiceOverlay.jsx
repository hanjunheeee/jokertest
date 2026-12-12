// 사망 후 선택 창: 관전 계속하기·게임 나가기(벌 없음 안내), 산 사람 나가기 실패·결과 모름이면 나가기 안내만 표시
// OverlayLayer가 씀, 열림·선택은 useDeadChoice (나가기는 화면 틀의 useInGameExit 손잡이), 글·색은 데스크톱과 같음
// 모바일은 ParchmentFrame(9-slice)으로 그림 — img 양피지+vw는 폰에서 거의 안 커짐
import InGameParchmentConfirmButton from "@/domains/game/ingame/components/parchment/InGameParchmentConfirmButton.js"
import { PLAYER_CARD_OVERLAY_ASSETS } from "@/domains/game/ingame/constants/board/ingamePlayerCardOverlayAssets.js"
import {
    DEAD_CHOICE_ACTION_BTN_CLASS,
    DEAD_CHOICE_BODY_CLASS,
    DEAD_CHOICE_BUTTON_LABEL_CLASS,
    DEAD_CHOICE_BUTTON_ROW_CLASS,
    DEAD_CHOICE_NOTICE_CLASS,
    DEAD_CHOICE_PARCHMENT_MOBILE_CONTENT_CLASS,
    DEAD_CHOICE_PARCHMENT_MOBILE_FRAME_CLASS,
    DEAD_CHOICE_TITLE_CLASS,
} from "@/domains/game/ingame/constants/parchment/ingameDeadParticipantChoiceLayout.js"
import { selectExitStatusNotice } from "@/domains/game/ingame/utils/exitConfirm.js"
import ParchmentDialog from "./parchment/ParchmentDialog.jsx"

const VARIANT_KEY = "deadParticipantChoiceMobile"

const PARCHMENT_PROPS = {
    parchmentFrameClassName: DEAD_CHOICE_PARCHMENT_MOBILE_FRAME_CLASS,
    parchmentContentClassName: DEAD_CHOICE_PARCHMENT_MOBILE_CONTENT_CLASS,
    centerInsetClassName: "safe-pt safe-pb",
}

// selfDead가 아니면(산 사람 나가기 실패·결과 모름·보내는 중) 사망 글 없이 나가기 안내만 표시
export default function DeadChoiceOverlay({ open, selfDead = true, ...props }) {
    return selfDead ? <DeadPanel open={open} {...props} /> : <LeaveNoticePanel open={open} {...props} />
}

function LeaveNoticePanel({ open, keepWatching, retry, resolveOutcome, exitStatus = "idle", exitErrorCode = null }) {
    const notice = selectExitStatusNotice(exitStatus, exitErrorCode)
    const busy = exitStatus === "pending"

    return (
        <ParchmentDialog
            open={open}
            variantKey={VARIANT_KEY}
            showConfirm={false}
            dialogLabel="게임 나가기 안내"
            {...PARCHMENT_PROPS}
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
                    onClick={keepWatching}
                    disabled={busy}
                />
                {exitStatus === "failed" ? (
                    <InGameParchmentConfirmButton
                        className={DEAD_CHOICE_ACTION_BTN_CLASS}
                        labelClassName={DEAD_CHOICE_BUTTON_LABEL_CLASS}
                        label="다시 시도"
                        assetSrc={PLAYER_CARD_OVERLAY_ASSETS.cancelButton}
                        onClick={() => retry?.()}
                    />
                ) : null}
                {exitStatus === "unresolved" ? (
                    <InGameParchmentConfirmButton
                        className={DEAD_CHOICE_ACTION_BTN_CLASS}
                        labelClassName={DEAD_CHOICE_BUTTON_LABEL_CLASS}
                        label="나가기 결과 확인"
                        assetSrc={PLAYER_CARD_OVERLAY_ASSETS.cancelButton}
                        onClick={() => resolveOutcome?.()}
                    />
                ) : null}
            </div>
        </ParchmentDialog>
    )
}

function DeadPanel({
    open,
    keepWatching,
    leave,
    retry,
    resolveOutcome,
    exitStatus = "idle",
    exitErrorCode = null,
}) {
    const notice = selectExitStatusNotice(exitStatus, exitErrorCode)
    const busy = exitStatus === "pending"

    return (
        <ParchmentDialog open={open} variantKey={VARIANT_KEY} showConfirm={false} {...PARCHMENT_PROPS}>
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
                    onClick={keepWatching}
                    disabled={busy}
                />
                <InGameParchmentConfirmButton
                    className={DEAD_CHOICE_ACTION_BTN_CLASS}
                    labelClassName={DEAD_CHOICE_BUTTON_LABEL_CLASS}
                    label="게임 나가기"
                    assetSrc={PLAYER_CARD_OVERLAY_ASSETS.cancelButton}
                    data-sfx-owner="explicit"
                    onClick={() => leave?.()}
                    disabled={busy || !leave}
                />
                {exitStatus === "failed" ? (
                    <InGameParchmentConfirmButton
                        className={DEAD_CHOICE_ACTION_BTN_CLASS}
                        labelClassName={DEAD_CHOICE_BUTTON_LABEL_CLASS}
                        label="다시 시도"
                        assetSrc={PLAYER_CARD_OVERLAY_ASSETS.cancelButton}
                        onClick={() => retry?.()}
                    />
                ) : null}
                {exitStatus === "unresolved" ? (
                    <InGameParchmentConfirmButton
                        className={DEAD_CHOICE_ACTION_BTN_CLASS}
                        labelClassName={DEAD_CHOICE_BUTTON_LABEL_CLASS}
                        label="나가기 결과 확인"
                        assetSrc={PLAYER_CARD_OVERLAY_ASSETS.cancelButton}
                        onClick={() => resolveOutcome?.()}
                    />
                ) : null}
            </div>
        </ParchmentDialog>
    )
}