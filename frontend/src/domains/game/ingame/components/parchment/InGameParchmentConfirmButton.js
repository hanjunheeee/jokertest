// 양피지 확인 버튼: 버튼 그림 위에 글자, 누르면 확인 소리
// 양피지 창 두 종류(ModalBase·ModalAnimated)와 밤 성공 자료 대기 창이 사용
import { createElement } from "react"
import {
  BTN_ASSET,
  CONFIRM_BTN_CLASS_TIGHT,
  IMG_CLASS,
  LABEL_CLASS,
  PARCHMENT_CONFIRM_LABEL,
} from "../../constants/parchment/ingameParchmentConfirmButton.js"
import { publicAsset } from "../../../../../shared/utils/publicAsset.js"
import { INGAME_FOCUS_RING_CLASS } from "../../constants/ingameFocusRing.js"

// 그림 버튼 하나, buttonRef로 바깥에서 초점 줄 수 있음
export default function InGameParchmentConfirmButton({
  label = PARCHMENT_CONFIRM_LABEL,
  onClick,
  className = CONFIRM_BTN_CLASS_TIGHT,
  labelClassName = LABEL_CLASS,
  buttonRef,
  sfxKind = "ui-confirm",
  type = "button",
  disabled = false,
  assetSrc = BTN_ASSET,
  ...buttonProps
}) {
  const focusClass = className.includes("focus-visible:")
    ? `outline-none ${className}`
    : `${className} ${INGAME_FOCUS_RING_CLASS}`
  const stateClass = disabled ? "cursor-not-allowed opacity-55" : "cursor-pointer"

  return createElement(
    "button",
    {
      type,
      ref: buttonRef,
      "aria-label": label,
      disabled,
      // 초점 테두리를 따로 정한 모양이 아니면 공용 초점 테두리를 붙임
      className: `${focusClass} ${stateClass}`.trim(),
      "data-sfx-kind": sfxKind,
      onClick,
    },
    createElement("img", {
      src: publicAsset(assetSrc),
      alt: "",
      draggable: false,
      className: IMG_CLASS,
    }),
    createElement(
      "span",
      { className: labelClassName },
      label,
    ),
  )
}
