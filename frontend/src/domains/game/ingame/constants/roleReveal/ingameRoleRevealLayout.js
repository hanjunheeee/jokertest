// 내 역할 보기 창 모양: 머리·역할 이름·설명·그림·같은 편 목록
// 내 역할 보기 창(InGameRoleRevealOverlay)이 사용

// 덮개와 가운데 판
export const BACKDROP_CLASS =
  "fixed inset-0 z-[55] cursor-default border-0 bg-black/65 p-0"

export const PANEL_WRAP_CLASS =
  "pointer-events-none fixed inset-0 z-[56] flex items-center justify-center px-[clamp(0.75rem,4vw,2rem)] py-[clamp(1rem,4vh,2rem)]"

export const PANEL_CLASS = "pointer-events-auto relative"

// 머리·닉네임·역할 이름·진영 표·설명 (양피지 위라 글은 전부 역할 이름과 같은 짙은 갈색 — 옅은 갈색은 어두운 얼룩 자리에서 안 보임)
export const HEADER_CLASS =
  "w-full space-y-0.5 border-b border-[#6b4321]/40 pb-[clamp(0.35rem,1vw,0.5rem)] text-center"

export const NICKNAME_CLASS =
  "text-[clamp(0.88rem,2.15vw,1.05rem)] font-semibold tracking-wide text-[#3a1a0c]"

export const ROLE_NAME_CLASS =
  "font-display text-[clamp(1.28rem,3.55vw,2rem)] font-medium leading-tight tracking-wide text-[#3a1a0c] antialiased"

export const DESC_CLASS =
  "text-[clamp(0.78rem,1.85vw,0.92rem)] leading-snug text-[#3a1a0c]"

// 진영 글 ("광대 진영"·"시민 진영"), 직업 이름 아래 한 줄
export const TEAM_LABEL_CLASS =
  "text-[clamp(0.76rem,1.75vw,0.9rem)] font-semibold tracking-wide text-[#3a1a0c]"

// 머리 글(닉네임·직업·진영)만 묶음 — 스탠딩은 본문 아래 별도
export const HEADER_ROW_CLASS =
  "flex w-full flex-col items-center justify-center"

// 본문(설명) 아래 가운데 스탠딩 (잘리지 않게 overflow 숨김 없음, 폭만 제한)
export const STANDING_WRAP_CLASS =
  "mt-[clamp(0.35rem,1vw,0.55rem)] flex w-full max-w-full shrink-0 justify-center"

// 내 서 있는 그림 — 글보다 크게, object-contain으로 전신이 보이게
export const STANDING_IMG_CLASS =
  "h-[clamp(7rem,19vw,10.75rem)] w-auto max-w-[min(100%,20rem)] shrink-0 select-none object-contain object-bottom drop-shadow-[0_5px_10px_rgba(0,0,0,0.32)]"

// 같은 편 목록과 이름 칩
export const ALLY_SECTION_CLASS =
  "w-full rounded border border-[#6b4321]/35 bg-black/5 p-[clamp(0.38rem,1vw,0.55rem)] text-[clamp(0.72rem,1.7vw,0.84rem)] text-[#3a1a0c]"

export const ALLY_LIST_CLASS =
  "mt-1 flex flex-wrap justify-center gap-1.5"

export const ALLY_CHIP_CLASS =
  "rounded-full border border-[#6b4321]/40 bg-[#3a1a0c]/10 px-[clamp(0.45rem,1.1vw,0.6rem)] py-[clamp(0.15rem,0.45vw,0.25rem)] text-[clamp(0.76rem,1.85vw,0.88rem)]"

// 확인 버튼
export const PRIMARY_BTN_CLASS =
  "mt-1 min-h-9 w-[min(14rem,100%)] rounded border border-[#6b4321] bg-[#3a1a0c] px-4 py-1.5 text-sm font-semibold tracking-wide text-[#f8ead2] transition hover:bg-[#5b3a20]"

// 나타나는 움직임 (움직임 줄이기면 거의 바로)
export const PANEL_TRANSITION = {
  duration: 0.42,
  ease: [0.22, 1, 0.36, 1],
}
