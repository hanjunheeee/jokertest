// 우리 배너 목록 받기 (켜짐·기간 안인 것만 서버가 골라 줌, 로그인한 사람만)
// AdBanner가 광고 줄이 처음 그려질 때 한 번 부름, 실패(서버 오류·끊김·로그인 풀림)면 빈 목록 → 광고 줄은 구글 광고만
import { apiClient } from "@/shared/api/client.js"

// → [{ id, title, linkUrl, imageUrl }]
export async function fetchHouseBanners() {
    try {
        // 광고 때문에 로그아웃 처리가 돌지 않게 401은 그냥 실패로
        const { banners } = await apiClient("/ads/banners", { unauthorizedInline: true })
        return Array.isArray(banners) ? banners : []
    } catch {
        return []
    }
}
