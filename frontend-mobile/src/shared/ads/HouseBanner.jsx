// 우리 배너 한 칸: 관리자가 올린 그림을 하단 광고 줄 320×50 칸에 맞춰 그림, 링크가 있으면 새 창으로
// AdBanner가 우리 차례에 그림, 그림을 못 받으면 onBroken(id)로 알림 (AdBanner가 그 배너를 빼고 다시 고름)
import { useEffect, useState } from "react"
import { API_BASE_URL } from "@/shared/env.js"
import { HOUSE_ROTATE_MS } from "@m/shared/ads/bannerTurn.js"

// 구글 칸(AdSlot banner)과 같은 크기 → 줄 높이(--mobile-ad-h)가 안 흔들림
const IMAGE_CLASS = "block h-[50px] w-[320px] max-w-full object-contain"

// banners = [{ id, title, linkUrl, imageUrl }], startAt = 이 화면에서 처음 보일 배너 번호
export default function HouseBanner({ banners, startAt, onBroken }) {
    const [tick, setTick] = useState(0)

    useEffect(() => {
        if (banners.length < 2) return undefined
        const timer = setInterval(() => setTick((count) => count + 1), HOUSE_ROTATE_MS)
        return () => clearInterval(timer)
    }, [banners.length])

    const banner = banners[(startAt + tick) % banners.length]
    const image = (
        <img
            src={`${API_BASE_URL ?? ""}${banner.imageUrl}`}
            alt={banner.title}
            width={320}
            height={50}
            className={IMAGE_CLASS}
            onError={() => onBroken(banner.id)}
        />
    )

    // 링크 없으면 눌러도 아무 일 없음
    if (!banner.linkUrl) return <div data-ad-house={banner.id}>{image}</div>
    return (
        <a href={banner.linkUrl} target="_blank" rel="noopener noreferrer" data-ad-house={banner.id} aria-label={`${banner.title} (새 창)`}>
            {image}
        </a>
    )
}
