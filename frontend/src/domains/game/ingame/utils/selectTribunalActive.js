// 재판 단계가 진행 중인지 (피고 지정·판정 전), 채팅·시간바·연출 문지기가 같은 조건으로 씀
export function selectTribunalActive(state) {
  return state?.phase === "TRIBUNAL"
    && Boolean(state?.tribunal?.defendantUuid)
    && state.tribunal.resolved !== true
}