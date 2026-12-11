// 플레이어 목록 옆 창 (전적·설정과 같은 SidePanel 틀)
// InGamePage가 사용
import SidePanel from "../SidePanel.jsx"
import PlayerRosterListContent from "./PlayerRosterListContent.jsx"

export default function PlayerRosterPanel({ open, onClose }) {
  return (
    <SidePanel
      open={open}
      onClose={onClose}
      ariaLabel="플레이어 목록"
      closeAriaLabel="플레이어 목록 닫기"
    >
      <PlayerRosterListContent />
    </SidePanel>
  )
}