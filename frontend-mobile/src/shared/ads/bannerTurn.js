// 하단 광고 줄 차례 고르기: 구글 광고와 우리 배너를 화면 옮길 때마다 번갈아
// AdBanner가 씀 (구글 칸을 시간마다 다시 부르지 않기 — AdSense 자동 새로 고침 금지, docs/모바일-광고/결정.md)

// 우리 배너가 여럿이면 우리 차례 안에서 이 간격으로 다음 그림 (우리 그림이라 AdSense 정책과 상관없음)
export const HOUSE_ROTATE_MS = 8000

// turn = 광고 줄이 뜬 뒤 화면을 옮긴 수 (첫 화면 0), houseCount = 쓸 수 있는 우리 배너 수
// google = 구글 칸 모양 "live" | "placeholder"(개발 회색 상자) | "off"(설정 없음·못 불러옴·빈 광고)
// 둘 다 있으면 짝수 차례 구글·홀수 차례 우리 배너 (첫 화면이 구글이라 배너 목록이 늦게 와도 그 화면 구글 칸을 안 걷어냄)
// 예: { turn:3, houseCount:2, google:"live" } → { source:"house", index:1 }, { turn:0, houseCount:0, google:"off" } → null (줄 접힘)
export function pickBanner({ turn, houseCount, google }) {
    const hasGoogle = google !== "off"
    if (houseCount > 0 && hasGoogle) {
        if (turn % 2 === 0) return { source: "google" }
        return { source: "house", index: ((turn - 1) / 2) % houseCount }
    }
    if (houseCount > 0) return { source: "house", index: turn % houseCount }
    if (hasGoogle) return { source: "google" }
    return null
}
