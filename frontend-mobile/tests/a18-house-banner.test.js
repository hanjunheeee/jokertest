// 모바일 하단 광고 줄 우리 배너 시험: 구글 광고와 우리 배너가 화면 옮길 때마다 번갈아, 구글 막힘·빈 광고면 우리 배너로, 둘 다 없으면 줄 접힘, 목록 서버 오류면 구글만, 한 화면에서 구글 칸을 시간으로 다시 안 부름
// 목록 A18 모바일 A18-M-015~022 (돌리기: frontend-mobile 폴더에서 node --test tests/a18-house-banner.test.js), 광고 꾸러미·배너 목록 요청은 가짜(a00-ads)
import "./helpers/mobileLoader.mjs"
import { FAKE_CLIENT, FAKE_SLOTS, adFills, failAdScript, houseRequests, setAds, setHouseBanners } from "./a00-ads.mjs"
import { React, act, render } from "./helpers/dom.mjs"
import { test, afterEach, mock } from "node:test"
import assert from "node:assert/strict"
import { flush, flushNow } from "./a00-kit.mjs"

const { readAdConfig } = await import("@m/shared/ads/adConfig.js")
const { pickBanner, HOUSE_ROTATE_MS } = await import("@m/shared/ads/bannerTurn.js")
const { default: MobileShell } = await import("@m/shared/layouts/MobileShell.jsx")
const { createMemoryRouter, RouterProvider } = await import("react-router-dom")

const LIVE_ENV = { VITE_AD_PROVIDER: "adsense", VITE_ADSENSE_CLIENT: FAKE_CLIENT, VITE_ADSENSE_SLOT_BANNER: FAKE_SLOTS.banner, VITE_ADSENSE_SLOT_INTERSTITIAL: FAKE_SLOTS.interstitial }
// 관리자가 올린 배너 둘 (하나는 링크 있음, 하나는 없음)
const EVENT = Object.freeze({ id: 7, title: "겨울 행사", linkUrl: "https://example.com/winter", imageUrl: "/ads/banners/7/image?v=1" })
const NOTICE = Object.freeze({ id: 9, title: "새 직업 안내", linkUrl: null, imageUrl: "/ads/banners/9/image?v=2" })

let view = null
let router = null
afterEach(() => {
    mock.timers.reset()
    view?.unmount()
    view = null
    router = null
    setAds(readAdConfig({}), false)
    failAdScript(false)
    setHouseBanners([])
    houseRequests.length = 0
})

// 모바일 틀 아래 그 주소 화면 (광고 설정·배너 목록을 먼저 정함)
async function openShell(path, { ads = LIVE_ENV, banners = [EVENT, NOTICE] } = {}) {
    setAds(readAdConfig(ads), false)
    setHouseBanners(banners)
    router = createMemoryRouter([
        { element: React.createElement(MobileShell), children: [{ path: "*", element: React.createElement("p", null, "화면") }] },
    ], { initialEntries: [path] })
    view = render(React.createElement(RouterProvider, { router }))
    await flush()
}
async function go(path) {
    await act(async () => {
        await router.navigate(path)
    })
    await flush()
}

const strip = () => document.querySelector("aside[aria-label='광고']")
const googleSlot = () => strip()?.querySelector("ins.adsbygoogle") ?? null
const house = () => strip()?.querySelector("[data-ad-house]") ?? null
// 지금 줄에 무엇이 있나 → "google" | "house:7" | "none"
const showing = () => {
    if (!strip()) return "none"
    if (googleSlot()) return "google"
    if (house()) return `house:${house().getAttribute("data-ad-house")}`
    return "empty"
}

test("A18-M-015 차례 규칙: 둘 다 → 구글·우리 1번·구글·우리 2번·…, 우리 것만 → 화면마다 다음 배너, 구글만 → 늘 구글, 둘 다 없음 → 줄 없음", () => {
    const both = [0, 1, 2, 3, 4, 5].map((turn) => pickBanner({ turn, houseCount: 2, google: "live" }))
    assert.deepEqual(both, [
        { source: "google" }, { source: "house", index: 0 }, { source: "google" },
        { source: "house", index: 1 }, { source: "google" }, { source: "house", index: 0 },
    ])
    assert.deepEqual([0, 1, 2].map((turn) => pickBanner({ turn, houseCount: 2, google: "off" })), [
        { source: "house", index: 0 }, { source: "house", index: 1 }, { source: "house", index: 0 },
    ])
    assert.deepEqual(pickBanner({ turn: 1, houseCount: 0, google: "placeholder" }), { source: "google" })
    assert.equal(pickBanner({ turn: 0, houseCount: 0, google: "off" }), null)
})

test("A18-M-016 구글 + 우리 배너 둘: 로비 구글 → 상점 우리 1번(새 창·noopener) → 마이페이지 구글 → 서고 우리 2번(링크 없음), 그림은 서버 주소", async () => {
    await openShell("/lobby")
    assert.equal(showing(), "google")
    await go("/store")
    assert.equal(showing(), "house:7")
    const link = house()
    assert.equal(link.tagName, "A")
    assert.equal(link.getAttribute("href"), EVENT.linkUrl)
    assert.equal(link.getAttribute("target"), "_blank")
    assert.equal(link.getAttribute("rel"), "noopener noreferrer")
    const image = link.querySelector("img")
    assert.equal(image.getAttribute("src"), `http://api.test${EVENT.imageUrl}`)
    assert.equal(image.getAttribute("alt"), EVENT.title)
    await go("/mypage")
    assert.equal(showing(), "google")
    await go("/library")
    assert.equal(showing(), "house:9")
    assert.equal(house().tagName, "DIV", "링크 없는 배너가 눌리는 링크로 그려짐")
    assert.equal(house().querySelector("a"), null)
    assert.equal(houseRequests.length, 1, "화면마다 배너 목록을 다시 받음")
})

test("A18-M-017 구글 광고 꾸러미가 막힘(광고 막기·끊김) → 그 화면부터 우리 배너, 다음 화면들도 우리 배너만", async () => {
    failAdScript(true)
    await openShell("/lobby")
    assert.equal(showing(), "house:7")
    await go("/store")
    assert.match(showing(), /^house:/)
    await go("/mypage")
    assert.match(showing(), /^house:/)
})

test("A18-M-018 구글이 빈 광고(unfilled) 표시 → 우리 배너로 바뀜, 우리 배너도 없으면 줄이 접힘(줄 높이 0)", async () => {
    await openShell("/lobby")
    assert.equal(showing(), "google")
    act(() => { googleSlot().setAttribute("data-ad-status", "unfilled") })
    await flush()
    assert.equal(showing(), "house:7")
    view.unmount()

    await openShell("/lobby", { banners: [] })
    assert.equal(showing(), "google")
    act(() => { googleSlot().setAttribute("data-ad-status", "unfilled") })
    await flush()
    assert.equal(showing(), "none")
    // 줄 높이 --mobile-ad-h는 .mobile-shell:has(> .mobile-ad-banner)일 때만 붙음 (index.css)
    assert.equal(document.querySelector(".mobile-shell > .mobile-ad-banner"), null)
})

test("A18-M-019 구글 설정 없는 운영 빌드: 우리 배너만 → 화면마다 우리 배너, 구글 칸·꾸러미 안 부름 / 우리 배너도 없음 → 줄 없음", async () => {
    await openShell("/lobby", { ads: {} })
    assert.equal(showing(), "house:7")
    await go("/store")
    assert.equal(showing(), "house:9")
    assert.equal(document.querySelector("ins.adsbygoogle"), null)
    view.unmount()

    await openShell("/lobby", { ads: {}, banners: [] })
    assert.equal(showing(), "none")
    assert.equal(document.querySelector(".mobile-shell > .mobile-ad-banner"), null)
})

test("A18-M-020 배너 목록 서버 오류(500) → 화면 안 깨지고 구글만, 화면 옮겨도 같은 구글 칸 그대로(다시 안 부름)", async () => {
    setHouseBanners({ status: 500 })
    await openShell("/lobby", { banners: { status: 500 } })
    assert.equal(showing(), "google")
    const first = googleSlot()
    const fills = adFills()
    await go("/store")
    await go("/mypage")
    assert.equal(googleSlot(), first, "구글만 있는데 화면 옮길 때 칸을 새로 만듦")
    assert.equal(adFills(), fills)
})

test("A18-M-021 한 화면에서 시간이 가도 구글 칸을 다시 안 부름(자동 새로 고침 금지), 우리 차례엔 8초마다 다음 배너", async () => {
    mock.timers.enable({ apis: ["setInterval"] })
    await openShell("/lobby")
    assert.equal(showing(), "google")
    const fills = adFills()
    const slot = googleSlot()
    act(() => { mock.timers.tick(HOUSE_ROTATE_MS * 4) })
    await flushNow()
    assert.equal(adFills(), fills, "시간이 가니 구글 칸을 다시 채워 달라고 함")
    assert.equal(googleSlot(), slot)

    await go("/store")
    assert.equal(showing(), "house:7")
    act(() => { mock.timers.tick(HOUSE_ROTATE_MS) })
    await flushNow()
    assert.equal(showing(), "house:9")
    act(() => { mock.timers.tick(HOUSE_ROTATE_MS) })
    await flushNow()
    assert.equal(showing(), "house:7")
    assert.equal(adFills(), fills)
})

test("A18-M-022 판 화면(/ingame)·로그인 화면엔 우리 배너도 없음, 배너 목록도 안 부름 / 그림을 못 받으면(꺼진 배너 등) 그 배너만 빠짐", async () => {
    await openShell("/ingame")
    assert.equal(strip(), null)
    await go("/login")
    assert.equal(strip(), null)
    assert.equal(houseRequests.length, 0)
    view.unmount()

    await openShell("/lobby", { ads: {} })
    assert.equal(showing(), "house:7")
    act(() => { house().querySelector("img").dispatchEvent(new window.Event("error")) })
    await flush()
    assert.equal(showing(), "house:9")
    act(() => { house().querySelector("img").dispatchEvent(new window.Event("error")) })
    await flush()
    assert.equal(showing(), "none")
})
