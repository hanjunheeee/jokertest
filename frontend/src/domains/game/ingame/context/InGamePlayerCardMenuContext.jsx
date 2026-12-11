// 카드 메뉴·플레이어 목록이 같은 열림·고르기 상태를 쓰게 함 (보드·옆 창이 따로 훅 부르면 어긋남)
import { createContext, useContext } from "react"
import { useInGamePlayerCardMenuState } from "../hooks/useInGamePlayerCardMenuState.js"

const InGamePlayerCardMenuContext = createContext(null)

export function InGamePlayerCardMenuProvider({ children }) {
  const value = useInGamePlayerCardMenuState()
  return (
    <InGamePlayerCardMenuContext.Provider value={value}>
      {children}
    </InGamePlayerCardMenuContext.Provider>
  )
}

export function useInGamePlayerCardMenu() {
  const value = useContext(InGamePlayerCardMenuContext)
  if (value === null) {
    throw new Error("useInGamePlayerCardMenu는 InGamePlayerCardMenuProvider 안에서만 쓸 수 있다")
  }
  return value
}