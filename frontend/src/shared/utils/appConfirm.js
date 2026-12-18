// 앱 확인 창 (기본: window.confirm, 설치 시 PC·모바일 양피지 확인 창)
let handler = null
// 지금까지 연 확인 창 수 (양피지 확인 창은 한 칸이라 새 창이 앞 창을 덮고 앞 창 답은 안 옴 → 부른 쪽이 "내 창이 덮였나" 볼 때 씀)
let openCount = 0
// 마지막으로 연 확인 창이 답을 받았는지 (화면엔 마지막 창만 보이므로 이것이 "지금 확인 창이 떠 있나")
let latestAnswered = true

export function getAppConfirmOpenCount() {
  return openCount
}

// 지금 확인 창이 떠 있는지 (예: 대기방 브라우저 뒤로 가기가 창 위에 또 창을 띄우지 않게)
export function isAppConfirmOpen() {
  return !latestAnswered
}

export function setAppConfirmHandler(fn) {
  handler = typeof fn === "function" ? fn : null
}

export async function appConfirm(message) {
  openCount += 1
  const seq = openCount
  latestAnswered = false
  try {
    if (handler) {
      return await handler(message)
    }
    if (typeof window !== "undefined" && typeof window.confirm === "function") {
      return window.confirm(message)
    }
    return false
  } finally {
    if (seq === openCount) latestAnswered = true
  }
}
