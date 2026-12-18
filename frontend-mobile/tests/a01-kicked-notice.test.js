// 모바일 쫓겨난 사람 화면 시험: room_kicked{나} → 방 비우고 방 목록으로 + 추방 안내 글, 방 목록에서 "추방 안내" 양피지 시트, 확인으로 닫힘
// 남·옛 방 회차 알림은 무시 (데스크톱 kicked.test.js A01-F-553~555·728과 같은 약속, 돌리기: frontend-mobile 폴더에서 node --test tests/a01-kicked-notice.test.js)
import "./helpers/mobileLoader.mjs"
import { React } from "./helpers/dom.mjs"
import { test, afterEach } from "node:test"
import assert from "node:assert/strict"
import { click, flush, textOf } from "./a00-kit.mjs"
import { fakeSocket, fire, renderRoute, resetGame, useAuthStore } from "./a00-game.mjs"

const { default: GameMatchingPage } = await import("@m/domains/game/matching/pages/GameMatchingPage.jsx")
const { default: MultiplayEntryPage } = await import("@m/domains/game/mode/pages/MultiplayEntryPage.jsx")
const { useMatchingStore } = await import("@/domains/game/matching/store/matchingStore.js")

let view = null
afterEach(() => {
    resetGame(view)
    view = null
    useMatchingStore.getState().clearRoom?.()
    useMatchingStore.getState().dismissMatchingLobbyNotice?.()
})

const KICKED_TEXT = "방장에 의해 대기방에서 추방되었습니다."

// 손님(나래, pB)이 앉은 방 (방장 가람)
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

// 서버가 대상에게 보내는 쫓겨남 알림 모양 (backend room/host.js kickedEvent)
const kickedPayload = (extra = {}) => ({
    roomId: "room-k", roomInstanceId: "inst-k", bootEpoch: "boot-k",
    targetUuid: "pB", targetMembershipId: "m-pB", hostUuid: "pA", requestId: "req-1", ...extra,
})

// 나래로 로그인해 대기방 화면에 앉힘
async function seatInRoom() {
    const room = roomOf()
    const socket = fakeSocket({ acks: { get_current_room: { ok: true, room } } })
    useAuthStore.setState({ isLoggedIn: true, user: { uuid: "pB", nickname: "나래" } })
    useMatchingStore.getState().setRoom(room)
    view = await renderRoute(socket, React.createElement(GameMatchingPage), { path: "/game-matching" })
    await flush(10)
    return socket
}

const elsewhere = () => document.querySelector("[data-elsewhere]")?.getAttribute("data-elsewhere") ?? null
const noticeSheet = () => document.querySelector('[data-testid="matching-lobby-notice"]')

test("A01-M-701 대기방 + room_kicked{나, 지금 방 회차} → 방 비움·방 목록(/multiplay)으로, 추방 안내 글이 쌓임", async () => {
    const socket = await seatInRoom()
    assert.equal(useMatchingStore.getState().isInRoom, true)
    // 쫓겨난 뒤엔 서버도 방 없음으로 답함
    socket.acks.get_current_room = { ok: true, room: null }
    await fire(socket, "room_kicked", kickedPayload())
    assert.equal(useMatchingStore.getState().isInRoom, false, "방 값이 남음")
    assert.equal(elsewhere(), "/multiplay")
    assert.equal(useMatchingStore.getState().matchingLobbyNotice, KICKED_TEXT)
})

test("A01-M-702 room_kicked{남} / 옛 방 회차 → 방 그대로·이동 없음·안내 글 없음", async () => {
    const socket = await seatInRoom()
    await fire(socket, "room_kicked", kickedPayload({ targetUuid: "pC", targetMembershipId: "m-pC" }))
    await fire(socket, "room_kicked", kickedPayload({ roomInstanceId: "inst-old" }))
    assert.equal(useMatchingStore.getState().isInRoom, true)
    assert.equal(useMatchingStore.getState().roomId, "room-k")
    assert.equal(elsewhere(), null, "다른 화면으로 옮겨짐")
    assert.equal(useMatchingStore.getState().matchingLobbyNotice, null)
})

test("A01-M-703 방 목록 + 추방 안내 글 → '추방 안내' 양피지 시트(글 role=alert), '확인' 누르면 닫히고 글 지워짐", async () => {
    const socket = fakeSocket({ acks: { enter_lobby: { ok: true, redirect: null }, get_current_room: { ok: true, room: null }, get_public_rooms: { ok: true, rooms: [] } } })
    useAuthStore.setState({ isLoggedIn: true, user: { uuid: "pB", nickname: "나래" } })
    useMatchingStore.getState().setMatchingLobbyNotice(KICKED_TEXT)
    view = await renderRoute(socket, React.createElement(MultiplayEntryPage), { path: "/multiplay" })
    await flush(8)

    const sheet = noticeSheet()
    assert.ok(sheet, "추방 안내 시트가 안 뜸")
    const dialog = sheet.querySelector('[role="dialog"]')
    assert.ok(dialog, "시트 안 대화 상자가 없음")
    assert.equal(textOf(dialog.querySelector("h2")), "추방 안내")
    assert.equal(textOf(dialog.querySelector('[role="alert"]')), KICKED_TEXT)
    const ok = [...dialog.querySelectorAll("button")].find((b) => textOf(b) === "확인")
    assert.ok(ok, "확인 단추가 없음")
    click(ok)
    await flush(3)
    assert.equal(noticeSheet(), null, "확인했는데 시트가 남음")
    assert.equal(useMatchingStore.getState().matchingLobbyNotice, null)
})

test("A01-M-704 방 목록 + 안내 글 없음 → 추방 안내 시트 없음", async () => {
    const socket = fakeSocket({ acks: { enter_lobby: { ok: true, redirect: null }, get_current_room: { ok: true, room: null }, get_public_rooms: { ok: true, rooms: [] } } })
    useAuthStore.setState({ isLoggedIn: true, user: { uuid: "pB", nickname: "나래" } })
    view = await renderRoute(socket, React.createElement(MultiplayEntryPage), { path: "/multiplay" })
    await flush(8)
    assert.equal(noticeSheet(), null)
})
