// 입력 줄 올리기 값(px): 요소 아래 끝이 보이는 칸(visualViewport) 아래로 가려진 만큼
// Composer가 씀, 바닥 자리·채팅 칸 안 어디 있든 같은 식 (안드로이드는 화면이 이미 줄어 0)
import { useEffect, useLayoutEffect, useRef, useState } from "react"

// enabled가 꺼지면 0 (크게 보기 시트는 시트가 직접 비킴)
export function useKeyboardLift(elementRef, enabled = true) {
    const [lift, setLift] = useState(0)
    // 화면에 실제로 붙어 있는 올림 값 (그린 뒤에만 바뀜)
    // iOS는 resize·scroll 알림이 그리기 전에 한꺼번에 옴 → 아직 안 붙은 값을 빼면 두 번 올림 (예: 134 → 268)
    const appliedRef = useRef(0)

    useLayoutEffect(() => {
        appliedRef.current = lift
    }, [lift])

    useEffect(() => {
        const viewport = window.visualViewport
        if (!enabled || !viewport) return undefined

        // 지금 붙은 값을 더해 원래 자리 아래 끝으로 계산 (올린 뒤 다시 재도 흔들리지 않게)
        const sync = () => {
            const el = elementRef.current
            if (!el) return
            const baseBottom = el.getBoundingClientRect().bottom + appliedRef.current
            const visibleBottom = viewport.offsetTop + viewport.height
            setLift(Math.max(0, Math.round(baseBottom - visibleBottom)))
        }

        sync()
        viewport.addEventListener("resize", sync)
        viewport.addEventListener("scroll", sync)
        return () => {
            viewport.removeEventListener("resize", sync)
            viewport.removeEventListener("scroll", sync)
            setLift(0)
        }
    }, [elementRef, enabled])

    return lift
}
