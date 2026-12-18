// 모바일 끊긴 동안 추방 시험: 다시 붙어 방 확인 답에 추방 안내 → 방 비우고 방 목록으로(알림 창 없이), 방 목록 답에 추방 안내 → "추방 안내" 시트
// 데스크톱 kicked-offline.test.js A01-F-740~744·750과 같은 약속 (로직은 데스크톱 훅을 같이 씀), 돌리기: frontend-mobile 폴더에서 node --test tests/a01-kicked-offline.test.js
import "./helpers/mobileLoader.mjs"
import { React } from "./helpers/dom.mjs"
import { test, afterEach } from "node:test"
import assert from "node:assert/strict"
import { flush, textOf } from "./a00-kit.mjs"
import { alerts, fakeSocket, renderRoute, resetGame, useAuthStore } from "./a00-game.mjs"

const { default: GameMatchingPage } = await import("@m/domains/game/matching/pages/GameMatchingPage.jsx")
const { default: MultiplayEntryPage } = await import("@m/domains/game/mode/pages/MultiplayEntryPage.jsx")
const { useMatchingStore } = await import("@/domains/game/matching/store/matchingStore.js")
const { __resetKickNoticeMemoryForTests } = await import("@/domains/game/matching/utils/kickNotice.js")

let view = null
afterEach(() => {
    resetGame(view)
    view = null
    useMatchingStore.getState().clearRoom?.()
    useMatchingStore.getState().dismissMatchingLobbyNotice?.()
    __resetKickNoticeMemoryForTests()
})

const KICKED_TEXT = "방장에 의해 대기방에서 추방되었습니다."

// 손님(나래, pB)이 앉아 있던 방 (방장 가람)
function roomOf() {
    return {
        roomId: "room-k", roomCode: "KK12AB",
        players: [
            { uuid: "pA", nickname: "가람", isReady: false, membershipId: "m-pA" },
            { uuid: "pB", nickname: "나래", isReady: false, membershipId: "m-pB" },
            { uuid: "pC", nickname: "다솜", isReady: false, membershipId: "m-pC" },
        ],
        hostUuid: "pA", reservedHostUuid: null, roomInstanceId: "inst-k", bootEpoch: "boot-k", canStart: false,
        accessType: "open", settingsVersion: 1,
        settings: { maxPlayers: 6, jokerCount: 1, roleCompositionMode: "auto", dayDiscussionTime: 60, dayVoteTime: 60, nightActionTime: 90 },
    }
}

// 서버가 방 확인·방 목록 답에 싣는 추방 안내 (backend room/kickNotice.js)
const notice = () => ({ id: "n-k", roomId: "room-k", roomInstanceId: "inst-k", bootEpoch: "boot-k", targetMembershipId: "m-pB", kickedAt: 1 })

const elsewhere = () => document.querySelector("[data-elsewhere]")?.getAttribute("data-elsewhere") ?? null
const noticeSheet = () => document.querySelector('[data-testid="matching-lobby-notice"]')

test("A01-M-710 대기방에서 다시 붙어 방 확인 → room:null + 추방 안내 → 방 비움·방 목록(/multiplay)으로, 알림 창 없음, 안내 글 = 추방", async () => {
    const socket = fakeSocket({ acks: { get_current_room: { ok: true, room: null, kickNotice: notice() } } })
    useAuthStore.setState({ isLoggedIn: true, user: { uuid: "pB", nickname: "나래" } })
    useMatchingStore.getState().setRoom(roomOf())
    view = await renderRoute(socket, React.createElement(GameMatchingPage), { path: "/game-matching" })
    await flush(20)
    assert.equal(elsewhere(), "/multiplay")
    assert.equal(useMatchingStore.getState().isInRoom, false)
    assert.equal(useMatchingStore.getState().matchingLobbyNotice, KICKED_TEXT)
    assert.deepEqual(alerts, [])
    const asked = socket.sent.find((s) => s.event === "get_current_room")
    assert.deepEqual(asked?.payload, { kickNotice: true })
})

test("A01-M-711 방 목록 열림 → enter_lobby { kickNotice: true }, 답에 추방 안내 → '추방 안내' 시트에 추방 글", async () => {
    const socket = fakeSocket({ acks: {
        enter_lobby: { ok: true, redirect: null, gameId: null, kickNotice: notice() },
        get_current_room: { ok: true, room: null }, get_public_rooms: { ok: true, rooms: [] },
    } })
    useAuthStore.setState({ isLoggedIn: true, user: { uuid: "pB", nickname: "나래" } })
    view = await renderRoute(socket, React.createElement(MultiplayEntryPage), { path: "/multiplay" })
    await flush(10)
    assert.deepEqual(socket.sent.find((s) => s.event === "enter_lobby")?.payload, { kickNotice: true })
    const sheet = noticeSheet()
    assert.ok(sheet, "추방 안내 시트가 안 뜸")
    assert.equal(textOf(sheet.querySelector('[role="dialog"] h2')), "추방 안내")
    assert.equal(textOf(sheet.querySelector('[role="alert"]')), KICKED_TEXT)
})

test("A01-M-712 방 목록 답에 추방 안내 없음 → 시트 없음", async () => {
    const socket = fakeSocket({ acks: {
        enter_lobby: { ok: true, redirect: null, gameId: null },
        get_current_room: { ok: true, room: null }, get_public_rooms: { ok: true, rooms: [] },
    } })
    useAuthStore.setState({ isLoggedIn: true, user: { uuid: "pB", nickname: "나래" } })
    view = await renderRoute(socket, React.createElement(MultiplayEntryPage), { path: "/multiplay" })
    await flush(10)
    assert.equal(noticeSheet(), null)
})

test("A01-M-713 방 확인 답의 추방 안내를 띄움 → 서버에 kick_notice_seen { id } (서버는 그때 지움, 답을 잃으면 다음 확인에 또 옴)", async () => {
    const socket = fakeSocket({ acks: { get_current_room: { ok: true, room: null, kickNotice: notice() } } })
    useAuthStore.setState({ isLoggedIn: true, user: { uuid: "pB", nickname: "나래" } })
    useMatchingStore.getState().setRoom(roomOf())
    view = await renderRoute(socket, React.createElement(GameMatchingPage), { path: "/game-matching" })
    await flush(20)
    const seen = socket.sent.filter((s) => s.event === "kick_notice_seen").map((s) => s.payload)
    assert.deepEqual(seen, [{ id: "n-k" }])
})
