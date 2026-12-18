// 재설정 링크 접수 안내: 양피지 + 확인·다시 보내기 (1분 재전송 대기 잠금·남은 초 안내 포함)
// PasswordResetRequestPage.jsx가 status=sent 일 때 씀
import { useEffect, useRef } from "react"
import { REQUEST_TEXT, resendWaitText } from "@/domains/auth/constants/recoveryMessages.js"
import { EMOTICON_PALETTE_ASSETS } from "@/domains/user/constants/emoticonPaletteAssets.js"
import { getInGameParchmentModalVariant } from "@/domains/game/ingame/constants/parchment/ingameParchmentModalVariants.js"
import ConfirmButton from "@m/shared/ui/modal/parchment/ConfirmButton.jsx"
import ParchmentFrame from "@m/shared/ui/modal/parchment/ParchmentFrame.jsx"
import { PARCHMENT_ALERT_MSG_CLASS } from "@m/shared/ui/modal/parchment/parchmentAlertStyle.js"
import SheetPortal from "@m/shared/ui/sheet/SheetPortal.jsx"

const VARIANT = getInGameParchmentModalVariant("gameStartBlocked")
const toFixed = (className) => className.replace(/^absolute /, "fixed ")
const COMPACT_BTN = "!w-[6.6rem]"
// 작은 글(0.84rem)은 위 여백 0이 단추 가운데 (확인 단추 기본 위 여백 0.18em을 빼서 전 자리 그대로)
const COMPACT_LABEL = "px-0.5 !pt-0 !text-[0.84rem] leading-none whitespace-nowrap"

// 확인은 닫기만, 다시 보내기는 1분 대기 뒤 활성화함
export default function ResetRequestSentDialog({
  open,
  onConfirm,
  onResend,
  resendWaitSec = 0,
  resendDisabled = false,
}) {
  const confirmRef = useRef(null)
  const locked = resendDisabled || resendWaitSec > 0

  useEffect(() => {
    if (open) confirmRef.current?.focus({ preventScroll: true })
  }, [open])

  return (
    <SheetPortal open={open} onClose={null} escSfx={false}>
      <div key="reset-request-sent" data-reset-request-sent="">
        <div className={toFixed(VARIANT.backdropClass)} aria-hidden="true" />
        <div className={toFixed(VARIANT.wrapClass)}>
          <div role="dialog" aria-modal="true" aria-live="polite" aria-label="재설정 요청 접수" className={VARIANT.panelClass}>
            <ParchmentFrame>
              <p className={PARCHMENT_ALERT_MSG_CLASS}>{REQUEST_TEXT.sent}</p>
              {resendWaitSec > 0 ? (
                <p className={PARCHMENT_ALERT_MSG_CLASS}>{resendWaitText(resendWaitSec)}</p>
              ) : null}
              <div className="mt-0.5 flex w-full max-w-full flex-row flex-nowrap items-center justify-center gap-1">
                <ConfirmButton
                  ref={confirmRef}
                  label="확인"
                  onClick={onConfirm}
                  buttonClassName={COMPACT_BTN}
                  labelClassName={COMPACT_LABEL}
                />
                <ConfirmButton
                  label="다시 보내기"
                  src={EMOTICON_PALETTE_ASSETS.cancelButton}
                  onClick={onResend}
                  disabled={locked}
                  sfxKind="ui-cancel"
                  buttonClassName={COMPACT_BTN}
                  labelClassName={COMPACT_LABEL}
                />
              </div>
            </ParchmentFrame>
          </div>
        </div>
      </div>
    </SheetPortal>
  )
}
