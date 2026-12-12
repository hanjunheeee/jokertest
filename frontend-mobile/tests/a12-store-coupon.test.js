// 모바일 상점 쿠폰 시험: 빌드 값 없이(운영 빌드와 같음) 아래 줄 쿠폰 단추가 보이고, 코드 넣으면 요청 1번 + 보유 재화 다시 받음
// 목록 A12 모바일 A12-M-018 (돌리기: frontend-mobile 폴더에서 node --test --test-concurrency=1 tests/a12-store-coupon.test.js)
import "./helpers/mobileLoader.mjs"
import "./helpers/dom.mjs"
import { test, afterEach } from "node:test"
import assert from "node:assert/strict"
import { act } from "./helpers/dom.mjs"
import { buttonNamed, click, flush, textOf, typeInto } from "./a00-kit.mjs"
import { resetGame, sentHttp, serveMatch, useAuthStore } from "./a00-game.mjs"
import * as S from "./a00-store.mjs"

let view = null
afterEach(() => {
    resetGame(view)
    view = null
    act(() => { useAuthStore.getState().logout() })
    window.history.replaceState(null, "", "/")
})

const REDEEM = "/economy/coupons/redeem"

test("A12-M-018 빌드 값 없음 → 아래 줄 \"쿠폰\" 단추 보임, 코드 넣고 사용하기 → 요청 1번·보상 글·보유 재화 다시 받음", async () => {
    const { uuid } = S.startStore({ gold: 1000 })
    serveMatch("POST", /^\/economy\/coupons\/redeem$/, S.reply(201, { ok: true, code: "A12-WELCOME", reward: { currency: "GOLD", amount: 100 } }))
    view = await S.openStore()

    const open = document.querySelector('button[aria-label="쿠폰"]')
    assert.ok(open !== null, "운영 빌드(값 없음)에서 모바일 쿠폰 단추가 안 보임")
    click(open)
    await flush(4)
    const input = document.querySelector('input[aria-label="쿠폰 코드"]')
    assert.ok(input !== null, "쿠폰 창이 안 열림")
    typeInto(input, " a12-welcome ")

    const walletPath = `/economy/accounts/${uuid}/wallet`
    const walletBefore = sentHttp("GET", walletPath).length
    click(buttonNamed("사용하기"))
    await flush(8)

    const sent = sentHttp("POST", REDEEM)
    assert.equal(sent.length, 1)
    assert.deepEqual(sent[0].body, { code: "A12-WELCOME" })
    assert.equal(textOf(document.querySelector('[data-store-coupon] [role="status"]')), "골드 100개를 받았습니다.")
    assert.ok(sentHttp("GET", walletPath).length > walletBefore, "됨 뒤 보유 재화를 다시 안 받음")
})
