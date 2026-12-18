// 모바일 결과 화면 뒤로 가기 실패 안내 시험 (버그 조사 2026-12-17 중간-5)
// 폰 뒤로 가기 → 확인 → 연결 끊겨 로비로 못 감이면 단추와 같은 실패 안내가 떠야 함 (데스크톱 W2-4A와 같은 기대), 돌리기: frontend-mobile 폴더에서 node --test tests/bugfix-2026-12-17-result-back-notice.test.js
import "./helpers/mobileLoader.mjs"
import { React, act } from "./helpers/dom.mjs"
import { test, afterEach } from "node:test"
import assert from "node:assert/strict"
import { flush, textOf } from "./a00-kit.mjs"
import { answerConfirm, confirms, endGame, fakeSocket, renderRoute, resetGame, router, seat, skipIntro } from "./a00-game.mjs"

const { default: GameResultPage } = await import("@m/domains/game/result/pages/GameResultPage.jsx")

let view = null
afterEach(() => { resetGame(view); view = null })

test("BUG-1217-M5 결과 화면 뒤로 가기 + 확인 + 연결 끊김 → '연결이 끊겨 로비로 가지 못했습니다…' 안내(exit), 화면 그대로", async () => {
    const socket = fakeSocket()
    seat({ n: 5, phase: "DAY" })
    endGame({ roles: ["CITIZEN", "JOKER", "CITIZEN", "DOCTOR", "CITIZEN"], winner: "CITIZEN" })
    view = await renderRoute(socket, React.createElement(GameResultPage), { path: "/gameresult", before: ["/ingame"] })
    await skipIntro()
    socket.connected = false
    answerConfirm(true)
    await act(async () => { router.navigate(-1) })
    await flush(5)
    assert.equal(confirms.at(-1), "로비로 나가시겠습니까?")
    const notice = document.querySelector('[data-testid="result-leave-notice"]')
    assert.ok(notice, "뒤로 가기 실패 안내가 없음")
    assert.equal(notice.getAttribute("data-notice-source"), "exit")
    assert.equal(textOf(notice), "연결이 끊겨 로비로 가지 못했습니다. 연결을 확인한 뒤 '로비로'를 다시 눌러 주세요.")
    assert.equal(router.state.location.pathname, "/gameresult")
})
