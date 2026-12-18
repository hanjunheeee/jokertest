// 대기방 무한 다시 그리기 버그 다시 일으키기 시험 (2026-12-17)
// 화면 틀 «뒤로» 등록(useShellBackButton)이 대기방 handleBack 이 바뀔 때마다 다시 등록 → 틀이 다시 그려 대기방도 다시 그림 → 새 handleBack → 끝없이 돎
// handleBack 이 그릴 때마다 새로 만들어지던 deleteRoom 을 물고 있어서 생김 (판 시작 뒤 /ingame 으로 못 넘어가 빈 화면)
import "./helpers/mobileLoader.mjs"
import { React } from "./helpers/dom.mjs"
import { test, afterEach } from "node:test"
import assert from "node:assert/strict"
import { flush } from "./a00-kit.mjs"
import { fakeSocket, renderRoute, resetGame, useAuthStore } from "./a00-game.mjs"

const { default: GameMatchingPage } = await import("@m/domains/game/matching/pages/GameMatchingPage.jsx")
const { ShellBackProvider, useShellBackContext } = await import("@m/shared/layouts/mobileShellBack.jsx")
const { useMatchingStore } = await import("@/domains/game/matching/store/matchingStore.js")

const h = React.createElement
let view = null
const realConsoleError = console.error
afterEach(() => {
    console.error = realConsoleError
    resetGame(view)
    view = null
    useMatchingStore.getState().clearRoom?.()
})

// 서버 방 값 모양: 정원 5, 3명 (방장 가람)
function roomOf() {
    return {
        roomId: "room-loop",
        roomCode: "LP12CD",
        title: "가람의 방",
        players: [
            { uuid: "pA", nickname: "가람", isReady: true, membershipId: "m-pA" },
            { uuid: "pB", nickname: "나래", isReady: false, membershipId: "m-pB" },
            { uuid: "pC", nickname: "다솜", isReady: false, membershipId: "m-pC" },
        ],
        hostUuid: "pA",
        reservedHostUuid: null,
        roomInstanceId: "inst-loop",
        bootEpoch: "boot-loop",
        canStart: false,
        accessType: "open",
        settingsVersion: 1,
        settings: { maxPlayers: 5, jokerCount: 1, roleCompositionMode: "auto", dayDiscussionTime: 60, dayVoteTime: 60, nightActionTime: 90 },
    }
}

// 틀 «뒤로» 값이 바뀐 횟수 세기 (MobileShell 대신 맥락만 읽음)
function BackProbe({ seen }) {
    const back = useShellBackContext()?.back ?? null
    if (seen.at(-1) !== back) seen.push(back)
    return null
}

for (const me of ["pA", "pB"]) {
    const who = me === "pA" ? "방장" : "참가자"
    test(`BUG-1217-LOOP ${who} 대기방: 틀 «뒤로» 등록이 한 번에 멈춤 (Maximum update depth 없음)`, async () => {
        // 끝없이 돌면 act 가 안 끝나서, 경고가 뜨는 순간 던져서 끊음 (실패로 남김)
        const loopWarnings = []
        console.error = (...args) => {
            const text = String(args[0] ?? "")
            if (text.includes("Maximum update depth")) {
                loopWarnings.push(text)
                throw new Error("무한 다시 그리기 감지")
            }
            realConsoleError(...args)
        }
        const room = roomOf()
        const socket = fakeSocket({ acks: { get_current_room: { ok: true, room } } })
        useAuthStore.setState({ isLoggedIn: true, user: { uuid: me, nickname: me } })
        useMatchingStore.getState().setRoom(room)
        const seen = []
        const page = h(ShellBackProvider, null, h(BackProbe, { seen }), h(GameMatchingPage))
        try {
            view = await renderRoute(socket, page, { path: "/game-matching" })
            await flush(10)
        } catch {
            // 위에서 던진 감지 오류 (아래 단언이 실패로 알림)
        }
        assert.deepEqual(loopWarnings, [], "무한 다시 그리기 경고가 떴음")
        const registered = seen.filter(Boolean)
        assert.equal(registered.length, 1, `틀 «뒤로»가 ${registered.length}번 다시 등록됨 (한 번이어야 함)`)
        assert.equal(registered[0].label, "대기방에서 뒤로")
    })
}
