// 화면 키보드가 올라온 동안만 <html>에 표시: data-keyboard="shrink"(안드로이드, 화면이 줄어듦)|"cover"(iOS, 화면 위를 덮음) + --keyboard-inset(아래 덮인 px)·--keyboard-top(위로 밀려 안 보이는 px)
// MobileShell이 한 번만 부름, index.css의 keyboard: 변형·광고 줄 접기가 이 표시가 있을 때만 걸림 → 키보드 없으면 화면 그대로
import { useEffect, useState } from "react"
import { measureInset } from "@m/shared/hooks/useKeyboardInset.js"

// fixed inset-0 창 자리에 붙임: 키보드가 올라온 동안만 키보드 위 보이는 칸으로 줄어듦 (iOS는 화면이 안 줄어 가운데 창 아래가 가려짐)
// Modal·쿠폰 창·대기방 채팅 시트가 씀
export const KEYBOARD_FIT_CLASS = "keyboard:top-[var(--keyboard-top)] keyboard:bottom-[var(--keyboard-inset)]"

// 이보다 많이 가려지면 키보드로 봄 (주소창 들썩임은 60px 안팎)
const KEYBOARD_MIN_PX = 120

// 글 넣는 칸에 초점이 있는지 (체크·라디오·단추 모양 input은 키보드 안 뜸)
export function isTypingTarget(el) {
  if (!el) return false
  if (el.tagName === "TEXTAREA" || el.isContentEditable) return true
  return el.tagName === "INPUT" && !["checkbox", "radio", "range", "button", "submit"].includes(el.type)
}

function clearMark(root) {
  delete root.dataset.keyboard
  root.style.removeProperty("--keyboard-inset")
  root.style.removeProperty("--keyboard-top")
}

// pathname: 화면을 옮기면 처음부터 다시 잼 (초점 칸이 지워질 땐 초점 빠짐 알림이 안 옴)
export function useKeyboardMark(pathname) {
  useEffect(() => {
    const root = document.documentElement
    const viewport = window.visualViewport
    // 키보드 없을 때 화면 크기: 안드로이드는 키보드만큼 화면 높이 자체가 줄어서 이것과 비교, 폭이 바뀌면(돌림) 새로 잼
    let calm = { width: window.innerWidth, height: root.clientHeight }
    let kind = null

    const update = (event) => {
      const typing = isTypingTarget(document.activeElement)
      if (!typing || window.innerWidth !== calm.width) calm = { width: window.innerWidth, height: root.clientHeight }
      // 안드로이드: 화면이 줄어든 만큼 / iOS: 화면은 그대로, 보이는 칸(visualViewport)만 줄어든 만큼
      const shrunk = calm.height - root.clientHeight
      const covered = viewport ? root.clientHeight - viewport.height : 0
      const nextKind = !typing ? null : shrunk > KEYBOARD_MIN_PX ? "shrink" : covered > KEYBOARD_MIN_PX ? "cover" : null

      if (!nextKind) {
        if (kind) clearMark(root)
        kind = null
        return
      }
      root.style.setProperty("--keyboard-inset", `${measureInset()}px`)
      root.style.setProperty("--keyboard-top", `${Math.round(viewport?.offsetTop ?? 0)}px`)
      root.dataset.keyboard = nextKind
      // 막 열렸거나 다른 칸으로 옮기면: 창 자리가 바뀐 뒤 그 칸을 보이는 곳으로
      if (!kind || event?.type === "focusin") {
        requestAnimationFrame(() => document.activeElement?.scrollIntoView?.({ block: "nearest" }))
      }
      kind = nextKind
    }

    update()
    viewport?.addEventListener("resize", update)
    viewport?.addEventListener("scroll", update)
    window.addEventListener("resize", update)
    document.addEventListener("focusin", update)
    return () => {
      viewport?.removeEventListener("resize", update)
      viewport?.removeEventListener("scroll", update)
      window.removeEventListener("resize", update)
      document.removeEventListener("focusin", update)
      clearMark(root)
    }
  }, [pathname])
}

// 키보드 표시가 있는지 (화면이 직접 재지 않고 <html> 표시만 읽음), 대기방 채팅 시트가 입력 줄 올리기를 끌 때 씀
export function useKeyboardOpen() {
  const [open, setOpen] = useState(() => document.documentElement.hasAttribute("data-keyboard"))

  useEffect(() => {
    const root = document.documentElement
    const observer = new MutationObserver(() => setOpen(root.hasAttribute("data-keyboard")))
    observer.observe(root, { attributes: true, attributeFilter: ["data-keyboard"] })
    return () => observer.disconnect()
  }, [])

  return open
}
