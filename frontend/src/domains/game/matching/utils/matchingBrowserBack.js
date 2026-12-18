// 대기방 브라우저 뒤로 가기를 막을지 판단 (useMatchingBrowserBack이 씀)
// 방에 앉은 사람(방장·손님) + 뒤로(POP)만 막음, 앞으로 가기(다음 칸 번호가 더 큼)·방 밖은 그대로 둠
// 손님도 막는 까닭: 앞 화면이 코드 입력(/roomInvite)처럼 enter_lobby 를 안 보내는 곳이면 서버에 자리가 남음 (2026-12-18)

// 예: { historyAction:"POP", isHost:true, currentIdx:3, nextIdx:2 } → true (방장 뒤로)
//     { historyAction:"POP", isGuest:true, currentIdx:3, nextIdx:2 } → true (손님 뒤로)
//     { historyAction:"POP", isHost:true, currentIdx:3, nextIdx:4 } → false (앞으로)
//     { historyAction:"POP", isHost:false, isGuest:false } → false (방 밖)
//     칸 번호를 모르면(메모리 라우터 등) 뒤로로 봄 → true
export function shouldBlockMatchingPop({ historyAction, isHost, isGuest = false, currentIdx = null, nextIdx = null }) {
  if (historyAction !== "POP") return false
  if (isHost !== true && isGuest !== true) return false
  if (Number.isInteger(currentIdx) && Number.isInteger(nextIdx) && nextIdx > currentIdx) return false
  return true
}
