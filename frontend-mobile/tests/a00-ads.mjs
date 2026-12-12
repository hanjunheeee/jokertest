// M-1 모바일 광고 시험 몫 도우미: 광고 설정·광고 꾸러미 불러오기·우리 배너 목록을 가짜로 바꿔 끼움 (진짜 AdSense 스크립트·요청이 안 나가게)
// a18-*.test.js가 mobileLoader 바로 다음, 광고 화면을 부르기 전에 import (공용 아님)
import { stubModule } from "./helpers/mobileLoader.mjs"

// 누가 봐도 가짜인 광고 계정·단위 (모양만 ca-pub-숫자)
export const FAKE_CLIENT = "ca-pub-0000000000000000"
export const FAKE_SLOTS = Object.freeze({ banner: "1111111111", interstitial: "2222222222" })

// 이 빌드의 광고 설정 → 시험이 바꿀 수 있는 값 (setAds로)
stubModule("shared/ads/currentAdConfig.js", `
export let AD_CONFIG = Object.freeze({ provider: null, client: "", slots: Object.freeze({ banner: "", interstitial: "" }) })
export let AD_IS_DEV = false
globalThis.__m1SetAds = (config, isDev) => { AD_CONFIG = config; AD_IS_DEV = isDev }
`)
// 광고 꾸러미 불러오기·채우기 → 부른 계정·채워 달라고 한 수만 적어 둠 (스크립트 안 붙임), 막힘 흉내는 failAdScript
stubModule("shared/ads/loadAdScript.js", `
globalThis.__m1AdLoads = []
globalThis.__m1AdFills = 0
globalThis.__m1AdScriptFails = false
export function loadAdScript(client) {
    globalThis.__m1AdLoads.push(client)
    return globalThis.__m1AdScriptFails ? Promise.reject(new Error("blocked")) : Promise.resolve()
}
export function requestAdFill() { globalThis.__m1AdFills += 1; return true }
`)

// 광고 설정 바꾸기 (config = readAdConfig 결과, isDev = 개발 서버)
export function setAds(config, isDev = false) {
    globalThis.__m1SetAds(config, isDev)
}
// 가짜 꾸러미를 부른 기록
export const adLoads = () => globalThis.__m1AdLoads ?? []
// 구글 광고 칸을 채워 달라고 한 수 (한 화면에서 시간으로 다시 부르는지 셈)
export const adFills = () => globalThis.__m1AdFills ?? 0
// 광고 꾸러미 막힘 흉내 (광고 막기 프로그램·인터넷 끊김)
export function failAdScript(fails) {
    globalThis.__m1AdScriptFails = fails
}

// 우리 배너 목록 가짜 서버: GET …/ads/banners 답만 정함 (진짜 요청 안 나감, 다른 길은 404)
// 예: setHouseBanners([{ id:1, title:"행사", linkUrl:null, imageUrl:"/ads/banners/1/image?v=1" }]), setHouseBanners({ status: 500 })
let houseAnswer = { status: 200, banners: [] }
export const houseRequests = []
export function setHouseBanners(answer) {
    houseAnswer = Array.isArray(answer) ? { status: 200, banners: answer } : answer
}
globalThis.fetch = async (input) => {
    const url = new URL(String(input?.url ?? input), "http://localhost")
    if (!url.pathname.endsWith("/ads/banners")) return new Response("{}", { status: 404, headers: { "content-type": "application/json" } })
    houseRequests.push(url.pathname)
    const body = houseAnswer.status === 200 ? { ok: true, banners: houseAnswer.banners } : { ok: false, code: "SERVER_ERROR" }
    return new Response(JSON.stringify(body), { status: houseAnswer.status, headers: { "content-type": "application/json" } })
}
