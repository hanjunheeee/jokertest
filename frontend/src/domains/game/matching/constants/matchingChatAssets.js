// 대기방 채팅 UI 그림
export const MATCHING_CHAT_ASSETS = Object.freeze({
  openButton: "/button/pc채팅창열기버튼.png".normalize("NFD"),
  mobileOpenButton: "/mobile/모바일채팅창열기 버튼.png".normalize("NFD"),
})

// 타이머 없는 클로즈업 틀에 맞춘 보내기 버튼 가로 보정 (인게임 CLOSEUP_SEND_BTN_SHIFT_CLASS보다 조금 더 왼쪽)
export const MATCHING_CHAT_CLOSEUP_SEND_BTN_SHIFT_CLASS =
  "-translate-x-[clamp(1.55rem,7.65cqi,2.35rem)]"