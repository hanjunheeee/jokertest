// 재판 UI 열림 상태(입장 연출·시트)를 인게임 화면·시간바·연출 문지기가 같이 씀
import { createContext, useContext } from "react"
import { useInGameTribunalSheetState } from "../hooks/overlays/useInGameTribunalSheetState.js"

const InGameTribunalUiContext = createContext(null)

export function InGameTribunalUiProvider({ externalOverlayOpen = false, children }) {
  const value = useInGameTribunalSheetState({ externalOverlayOpen })
  return (
    <InGameTribunalUiContext.Provider value={value}>
      {children}
    </InGameTribunalUiContext.Provider>
  )
}

export function useInGameTribunalUi() {
  return useContext(InGameTribunalUiContext)
}