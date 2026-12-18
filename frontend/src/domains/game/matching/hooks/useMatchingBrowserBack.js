// 대기방 브라우저·폰 "뒤로 가기" 막기: 방에 앉아 있으면 주소·화면을 대기방에 두고 앱 안 «뒤로»(handleBack)와 같은 길로 보냄
// 방장은 방 삭제 확인 창, 손님은 확인 없이 나가기(leave_room → 방 목록), useMatchingPage가 씀 (PC·모바일 같음)
// 판 화면 뒤로 가기 막기(useInGameExit의 useBlocker)와 같은 방식
import { useCallback, useContext, useEffect, useRef } from "react"
import { UNSAFE_DataRouterContext, useBlocker, useLocation } from "react-router-dom"
import { shouldBlockMatchingPop } from "../utils/matchingBrowserBack.js"
import { isAppConfirmOpen } from "@/shared/utils/appConfirm.js"

// 데이터 라우터가 아니면(MemoryRouter로 그린 시험) 아무것도 안 막는 빈 막기
const IDLE_BLOCKER = Object.freeze({ state: "unblocked", reset: undefined, proceed: undefined })
function useNoBlocker() {
  return IDLE_BLOCKER
}

// 지금 history 칸 번호 (브라우저 라우터가 history.state.idx에 적음, 메모리 라우터·모르면 null)
function readHistoryIdx() {
  if (typeof window === "undefined") return null
  const idx = window.history?.state?.idx
  return Number.isInteger(idx) ? idx : null
}

// isHost: 지금 방장인지, isGuest: 방에 앉은 손님인지, isInGame: 판이 시작됐는지(그러면 인게임 이동에 맡김)
// onBack: 앱 안 «뒤로»와 같은 함수 (방장이면 삭제 확인, 손님이면 나가기)
export function useMatchingBrowserBack({ isHost, isGuest = false, isInGame, onBack }) {
  // 막기 판단·막힌 뒤 처리는 늘 최신 값을 읽음 (막기 함수는 한 번만 만들어 라우터에 다시 안 걸게)
  const latest = useRef({ isHost, isGuest, isInGame, onBack })
  useEffect(() => {
    latest.current = { isHost, isGuest, isInGame, onBack }
  }, [isHost, isGuest, isInGame, onBack])

  // 대기방에 머무는 동안의 history 칸 번호 (뒤로·앞으로 가리기)
  const locationKey = useLocation().key
  const currentIdxRef = useRef(readHistoryIdx())
  useEffect(() => {
    currentIdxRef.current = readHistoryIdx()
  }, [locationKey])

  const shouldBlock = useCallback(({ historyAction }) => shouldBlockMatchingPop({
    historyAction,
    isHost: latest.current.isHost,
    isGuest: latest.current.isGuest,
    currentIdx: currentIdxRef.current,
    nextIdx: readHistoryIdx(),
  }), [])

  // useBlocker는 데이터 라우터 안에서만 됨 (앱은 PC·모바일 모두 createBrowserRouter), 라우터 종류는 그리는 동안 안 바뀜
  const hasDataRouter = useContext(UNSAFE_DataRouterContext) != null
  const useBlockerHere = hasDataRouter ? useBlocker : useNoBlocker
  const blocker = useBlockerHere(shouldBlock)

  // 주소 되돌림 기다리기 (화면을 떠나면 기다림 취소)
  const pendingRestore = useRef(null)
  useEffect(() => () => pendingRestore.current?.(), [])

  // 막히면 대기방에 머물고(reset) 앱 안 «뒤로»와 같은 길 (판이 막 시작됐으면 인게임 이동에 맡김)
  // 확인 창(방 삭제·추방 등)이 이미 떠 있으면 머물기만 함: 양피지 창은 한 칸이라 새 창이 앞 창을 덮어 앞 창 답이 영영 안 옴
  // 손님 «뒤로»는 방 목록으로 바꿔 넣기(replace) → 대기방 칸이 방 목록이 되어 또 뒤로 가면 앞 화면 (대기방으로 안 돌아옴)
  // 브라우저 주소가 대기방 칸으로 돌아온 뒤에 부름: 라우터가 막을 때 history.go 로 되돌리는데 이건 늦게 끝남
  //   → 그 전에 바꿔 넣으면 앞 화면 칸(코드 입력 등)이 방 목록으로 바뀌고, 주소창은 대기방인데 화면은 방 목록이 됨
  useEffect(() => {
    if (blocker.state !== "blocked") return
    blocker.reset?.()
    const runBack = () => {
      if (latest.current.isInGame) return
      if (isAppConfirmOpen()) return
      latest.current.onBack?.()
    }
    pendingRestore.current?.()
    pendingRestore.current = whenHistoryRestored(currentIdxRef.current, runBack)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blocker.state])
}

// 주소 되돌림 기다림 한도 (popstate 가 안 오면 이 뒤에 그냥 부름)
const RESTORE_WAIT_MS = 1000

// history 칸 번호가 target 으로 돌아오면 run (이미 돌아왔거나 칸 번호를 모르면 바로) → 기다림 취소 함수(바로 불렀으면 null)
// 예: 대기방 칸 3, 뒤로 가기로 2가 됐다가 라우터 되돌림으로 3이 되는 popstate 뒤 run
function whenHistoryRestored(target, run) {
  if (typeof window === "undefined" || target === null || readHistoryIdx() === target) {
    run()
    return null
  }
  let timer = null
  const stop = () => {
    window.removeEventListener("popstate", onPop)
    window.clearTimeout(timer)
  }
  function onPop() {
    if (readHistoryIdx() !== target) return
    stop()
    run()
  }
  window.addEventListener("popstate", onPop)
  timer = window.setTimeout(() => { stop(); run() }, RESTORE_WAIT_MS)
  return stop
}
