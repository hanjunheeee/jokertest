// 화면 맨 아래 광고 한 줄 (바닥 버튼 줄 아래, 위로 8px 띄움): 구글 광고와 우리 배너를 화면 옮길 때마다 번갈아
// MobileShell이 게임 바깥 화면에서만 그림, 둘 다 없음·실패면 줄째 접힘 (차례 규칙은 bannerTurn.js)
import { useEffect, useState } from "react"
import AdSlot from "@m/shared/ads/AdSlot.jsx"
import HouseBanner from "@m/shared/ads/HouseBanner.jsx"
import { slotMode } from "@m/shared/ads/adConfig.js"
import { pickBanner } from "@m/shared/ads/bannerTurn.js"
import { AD_CONFIG, AD_IS_DEV } from "@m/shared/ads/currentAdConfig.js"
import { fetchHouseBanners } from "@m/shared/ads/houseBanners.js"

// 높이·띄움은 index.css의 .mobile-ad-banner (shell 크롬·본문 높이 계산에 --mobile-ad-h 사용)
// pathname = 지금 화면 주소 (바뀔 때마다 차례 하나 넘김)
export default function AdBanner({ pathname }) {
    // 구글 칸을 못 불러왔거나 빈 광고면 이 줄이 떠 있는 동안 구글 차례는 우리 배너로 (구글만 있으면 줄 접힘, 예전과 같음)
    const [googleFailed, setGoogleFailed] = useState(false)
    // 우리 배너 목록 (받기 전엔 빈 목록)
    const [banners, setBanners] = useState([])
    const [view, setView] = useState({ pathname, turn: 0 })
    if (view.pathname !== pathname) setView({ pathname, turn: view.turn + 1 })

    useEffect(() => {
        let alive = true
        fetchHouseBanners().then((list) => {
            if (alive) setBanners(list)
        })
        return () => {
            alive = false
        }
    }, [])

    const mode = slotMode(AD_CONFIG, "banner", AD_IS_DEV)
    const pick = pickBanner({ turn: view.turn, houseCount: banners.length, google: googleFailed ? "off" : mode })
    if (!pick) return null

    return (
        <aside className="mobile-ad-banner" aria-label="광고">
            {pick.source === "house" ? (
                <HouseBanner
                    key={view.turn}
                    banners={banners}
                    startAt={pick.index}
                    onBroken={(id) => setBanners((list) => list.filter((banner) => banner.id !== id))}
                />
            ) : (
                <AdSlot name="banner" mode={mode} onEmpty={() => setGoogleFailed(true)} />
            )}
        </aside>
    )
}
