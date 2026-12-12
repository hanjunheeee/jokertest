// 모바일 대기방 채팅 시험(합친 화면): 받은 남의 말에만 "신고" 단추·태그 글은 글자로, 보낼 때 방·글만, 보내기 실패 글, 신고하면 채팅 시트 닫고 신고 시트 → 보낸 값·접수·신고됨
// 번호 A01-M-801~ (돌리기: frontend-mobile 폴더에서 node --test tests/a01-room-chat.test.js)
import "./helpers/mobileLoader.mjs"
import { act } from "./helpers/dom.mjs"
import { test, afterEach } from "node:test"
import assert from "node:assert/strict"
import { buttonNamed, buttonsNamed, click, flush, textOf, typeInto } from "./a00-kit.mjs"
import { fakeSocket, renderRoute, resetGame, useAuthStore } from "./a00-game.mjs"

const React = await import("react")
const { default: GameMatchingPage } = await import("@m/domains/game/matching/pages/GameMatchingPage.jsx")
const { useMatchingStore } = await import("@/domains/game/matching/store/matchingStore.js")

let view = null
afterEach(() => {
    resetGame(view)
    view = null
    useMatchingStore.getState().clearRoom?.()
})

// 서버처럼 uuid 모양 (신고 단추는 uuid일 때만)
const ROOM = "6f1c2d3e-0000-4000-8000-0000000b0801"
const ME = "a1b2c3d4-0000-4000-8000-0000000000a1"
const YOU = "a1b2c3d4-0000-4000-8000-0000000000a2"
const msgId = (n) => `9e000000-0000-4000-8000-${String(n).padStart(12, "0")}`
const line = (n, { from = YOU, nickname = "나래", text = `말${n}` } = {}) =>
    ({ roomId: ROOM, messageId: msgId(n), senderUuid: from, nickname, text, sentAt: 1_800_000_000_000 + n })

const room = {
    roomId: ROOM,
    roomCode: "M8AB12",
    players: [
        { uuid: ME, nickname: "가람", isReady: false, membershipId: "m-1" },
        { uuid: YOU, nickname: "나래", isReady: false, membershipId: "m-2" },
    ],
    hostUuid: ME,
    reservedHostUuid: null,
    roomInstanceId: "inst-m8",
    bootEpoch: "boot-m8",
    canStart: false,
    accessType: "open",
    settingsVersion: 1,
    settings: { maxPlayers: 6, jokerCount: 1, roleCompositionMode: "auto", dayDiscussionTime: 60, dayVoteTime: 60, nightActionTime: 90 },
}

async function openChat(acks = {}) {
    const socket = fakeSocket({ acks: { get_current_room: { ok: true, room }, ...acks } })
    useAuthStore.setState({ isLoggedIn: true, user: { uuid: ME, nickname: "가람" } })
    useMatchingStore.getState().setRoom(room)
    view = await renderRoute(socket, React.createElement(GameMatchingPage), { path: "/game-matching" })
    await flush(10)
    click(buttonNamed("채팅 열기"))
    await flush()
    return socket
}
const sheet = () => document.querySelector('[data-testid="matching-chat-sheet"]')
const hear = async (socket, payload) => { act(() => socket.fire("room_chat_message_received", payload)); await flush() }
const bubbles = () => [...(sheet()?.querySelectorAll("[data-talk-line]") ?? [])]
async function send(text) {
    typeInto(sheet().querySelector('textarea[aria-label="채팅 입력"]'), text)
    click(buttonNamed("채팅 보내기", sheet()))
    await flush(5)
}

test("A01-M-801 남의 말만 \"신고\" 단추, 내 말(보낸 답)엔 없음, 보낼 땐 방·글만 실음, 태그 글은 글자로", async () => {
    const socket = await openChat({ submit_room_chat_message: ({ text }) => ({ ok: true, message: line(2, { from: ME, nickname: "가람", text }) }) })
    await hear(socket, line(1, { text: "<b>굵게</b><script>window.__m=1</script>" }))
    await send("반가워")
    assert.deepEqual(socket.sentOf("submit_room_chat_message"), [{ roomId: ROOM, text: "반가워" }])
    const [other, mine] = bubbles()
    assert.equal(other.getAttribute("data-talk-line"), "other")
    assert.ok(textOf(other).includes("<b>굵게</b><script>window.__m=1</script>"))
    assert.equal(other.querySelector("b, script"), null)
    assert.ok(buttonNamed("나래 말 신고", other))
    assert.equal(mine.getAttribute("data-talk-line"), "mine")
    assert.equal(buttonsNamed("가람 말 신고", sheet()).length, 0)
})

test("A01-M-802 보내기 거절 RATE_LIMITED → 시트 안 오류 글, 입력 글 그대로", async () => {
    await openChat({ submit_room_chat_message: { ok: false, code: "RATE_LIMITED" } })
    await send("도배도배")
    assert.match(textOf(sheet().querySelector('[role="alert"]')), /너무 빨리/)
    assert.equal(sheet().querySelector('textarea[aria-label="채팅 입력"]').value, "도배도배")
})

test("A01-M-803 남의 말 \"신고\" → 채팅 시트 닫히고 신고 시트(나래), 보낸 값은 방·메시지 id·사유뿐 → 접수 글, 다시 열면 \"신고됨\" 잠김", async () => {
    const socket = await openChat({ report_room_chat_message: { ok: true, reportId: 3 } })
    await hear(socket, line(1, { text: "나쁜 말" }))
    click(buttonNamed("나래 말 신고", sheet()))
    await flush()
    assert.equal(sheet(), null, "채팅 시트가 안 닫힘")
    const reportSheet = document.querySelector('[data-testid="report-sheet"]')
    assert.ok(reportSheet, "신고 시트가 안 열림")
    assert.equal(textOf(reportSheet.querySelector('[data-testid="report-target"]')), "나래")
    click([...reportSheet.querySelectorAll('[role="radio"]')].find((radio) => textOf(radio) === "욕설"))
    click(reportSheet.querySelector('[data-testid="report-submit"]'))
    await flush(5)
    assert.deepEqual(socket.sentOf("report_room_chat_message"), [{ roomId: ROOM, messageId: msgId(1), reasonCode: "ABUSE" }])
    assert.match(textOf(reportSheet.querySelector('[data-testid="report-message"]')), /접수/)

    click(reportSheet.querySelector('[data-testid="report-cancel"]'))
    await flush()
    click(buttonNamed("채팅 열기"))
    await flush()
    const done = buttonNamed("나래 말 신고됨", sheet())
    assert.ok(done)
    assert.equal(done.disabled, true)
})

// 12-12 실제로 써 보기: 같은 계정 새 탭에 밀려 소켓이 끊긴 탭에서 보내기를 누르면 아무 일 없음(안내 없음)
test("A01-M-804 소켓 끊긴 채 보내기(새 탭에 밀림) → 시트 안 끊김 글·입력 글 그대로·안 보냄", async () => {
    const socket = await openChat({ submit_room_chat_message: ({ text }) => ({ ok: true, message: line(4, { from: ME, nickname: "가람", text }) }) })
    socket.connected = false
    await send("끊긴 뒤 말")
    assert.match(textOf(sheet().querySelector('[role="alert"]')), /연결이 끊겼습니다/)
    assert.equal(sheet().querySelector('textarea[aria-label="채팅 입력"]').value, "끊긴 뒤 말")
    assert.equal(socket.sentOf("submit_room_chat_message").length, 0)
})
