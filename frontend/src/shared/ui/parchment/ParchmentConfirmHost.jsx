// window.confirm 대체: 양피지 확인·취소 (게임 나가기·방 삭제 등 appConfirm)
// App.jsx가 마운트, main.jsx가 installParchmentConfirm
import { useEffect, useRef, useSyncExternalStore } from "react"
import { createPortal } from "react-dom"
import InGameParchmentModalBase from "@/domains/game/ingame/components/parchment/InGameParchmentModalBase.js"
import InGameParchmentConfirmButton from "@/domains/game/ingame/components/parchment/InGameParchmentConfirmButton.js"
import { BLOCKED_MSG_CLASS } from "@/domains/game/matching/constants/gameStartMessages.js"
import { CONFIRM_BTN_CLASS_RAISED_FOCUS } from "@/domains/game/ingame/constants/parchment/ingameParchmentConfirmButton.js"
import { MODAL_ASSETS } from "@/domains/game/matching/constants/friendInviteModalAssets.js"
import {
  getParchmentConfirmState,
  resolveParchmentConfirm,
  subscribeParchmentConfirm,
} from "./parchmentConfirm.js"

const HOST_LAYER_CLASS = "fixed inset-0 z-[200]"

function ConfirmMessage({ message }) {
  const lines = String(message ?? "").split("\n").map((line) => line.trim()).filter(Boolean)
  if (lines.length === 0) return null
  return (
    <div className="flex w-full flex-col gap-2 text-center">
      {lines.map((line, index) => (
        <p
          key={`${index}-${line}`}
          role={index === 0 ? "alert" : undefined}
          className={BLOCKED_MSG_CLASS}
        >
          {line}
        </p>
      ))}
    </div>
  )
}

export default function ParchmentConfirmHost() {
  const pending = useSyncExternalStore(subscribeParchmentConfirm, getParchmentConfirmState, () => null)
  const open = Boolean(pending)
  const confirmRef = useRef(null)

  useEffect(() => {
    if (open) confirmRef.current?.focus({ preventScroll: true })
  }, [open, pending?.message])

  if (!open || typeof document === "undefined" || !document.body) return null

  const cancel = () => resolveParchmentConfirm(false)
  const confirm = () => resolveParchmentConfirm(true)

  return createPortal(
    <InGameParchmentModalBase
      variantKey="gameStartBlocked"
      showConfirm={false}
      onDismiss={cancel}
      dialogLabel="확인"
      confirmButtonRef={confirmRef}
      focusKey={pending?.message}
      wrapperProps={{
        className: HOST_LAYER_CLASS,
        "data-parchment-confirm": "",
        "data-testid": "parchment-confirm",
      }}
    >
      <ConfirmMessage message={pending?.message} />
      <div className="mt-3 flex flex-wrap items-center justify-center gap-x-3 gap-y-2">
        <InGameParchmentConfirmButton
          label="확인"
          onClick={confirm}
          buttonRef={confirmRef}
          className={CONFIRM_BTN_CLASS_RAISED_FOCUS}
        />
        <InGameParchmentConfirmButton
          label="취소"
          onClick={cancel}
          className={CONFIRM_BTN_CLASS_RAISED_FOCUS}
          sfxKind="ui-cancel"
          assetSrc={MODAL_ASSETS.cancelButton}
        />
      </div>
    </InGameParchmentModalBase>,
    document.body,
  )
}