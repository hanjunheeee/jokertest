// 대기방 채팅 UI 그림
export const MATCHING_CHAT_ASSETS = Object.freeze({
  openButton: "/button/pc채팅창열기버튼.png".normalize("NFD"),
  mobileOpenButton: "/mobile/모바일채팅창열기 버튼.png".normalize("NFD"),
})

// 타이머 없는 클로즈업 틀에 맞춘 보내기 버튼 가로 보정 (인게임 CLOSEUP_SEND_BTN_SHIFT_CLASS보다 조금 더 왼쪽)
export const MATCHING_CHAT_CLOSEUP_SEND_BTN_SHIFT_CLASS =
  "-translate-x-[clamp(1.55rem,7.65cqi,2.35rem)]"

// PC 클로즈업: 말 따옴표와 신고 단추를 한 덩어리로 (줄 전체 flex에서 떨어지지 않게)
// gap은 ch(글자 폭) 단위 — 버튼 margin em은 너무 작아서 눈에 안 띔
export const MATCHING_CHAT_REPORT_INLINE_WRAP_CLASS =
  "inline-flex w-fit min-w-0 max-w-full flex-wrap items-baseline gap-x-[0.35ch]"

// CLOSEUP_TEXT_WRAP_TRIM_CLASS 오른쪽 여백 제거 (없으면 신고 단추가 멀리 떨어짐)
export const MATCHING_CHAT_REPORT_QUOTE_TRIM_CLASS = "!pr-0"

// PC 클로즈업 채팅 줄 신고 글씨 단추 (인게임 판 채팅엔 안 씀)
export const MATCHING_CHAT_REPORT_BTN_CLASS =
  "shrink-0 translate-y-[0.24em] cursor-pointer border-0 bg-transparent p-0 text-[0.8em] leading-none text-[#5c1212] underline underline-offset-[0.12em] decoration-[#5c1212] hover:text-[#751818] hover:decoration-[#751818] focus-visible:text-[#751818] disabled:cursor-default disabled:no-underline disabled:text-[#4a0e0e]/50 disabled:decoration-transparent"