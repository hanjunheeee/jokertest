// 모바일 대기방: 손님이 폰·브라우저 "뒤로 가기" → 틀 «대기방에서 뒤로»처럼 확인 없이 방을 나감 (2026-12-18)
// 예전: 막지 않아 앞 화면(코드 입력 /roomInvite 등)으로만 가서 서버에 방 자리가 남음 (그 화면은 enter_lobby 를 안 보냄)
// 돌리기: frontend-mobile 폴더에서 node --test tests/a01-guest-browser-back.test.js
import "./helpers/mobileLoader.mjs"
import { React, act, render } from "./helpers/dom.mjs"
import { test, afterEach } from "node:test"
import assert from "node:assert/strict"
import { flush, waitUntil } from "./a00-kit.mjs"
import { fakeSocket, renderRoute, resetGame, router, useAuthStore } from "./a00-game.mjs"

const { default: GameMatchingPage } = await import("@m/domains/game/matching/pages/GameMatchingPage.jsx")
const { ShellBackProvider, useShellBackContext } = await import("@m/shared/layouts/mobileShellBack.jsx")
const { default: ParchmentConfirmHost } = await import("@m/shared/ui/modal/parchment/ParchmentConfirmHost.jsx")
const { installParchmentConfirm, getParchmentConfirmState, resolveParchmentConfirm } = await import("@m/shared/ui/modal/parchment/parchmentConfirm.js")
const { setAppConfirmHandler, getAppConfirmOpenCount } = await import("@/shared/utils/appConfirm.js")
const { useMatchingStore } = await import("@/domains/game/matching/store/matchingStore.js")

const h = React.createElement
let view = null
let confirmHost = null
afterEach(() => {
    confirmHost?.unmount()
    confirmHost = null
    while (getParchmentConfirmState() !== null) resolveParchmentConfirm(false)
    setAppConfirmHandler(null)
    resetGame(view)
    view = null
    useMatchingStore.getState().clearRoom?.()
})

const NAMES = { pA: "가람", pB: "나래", pC: "다솜" }

// 서버 방 값 모양: 정원 5, 3명 (방장 가람, 나는 손님 나래)
function roomOf() {
    return {
        roomId: "room-gbb",
        roomCode: "GB12CD",
        title: "가람의 방",
        players: ["pA", "pB", "pC"].map((uuid) => ({ uuid, nickname: NAMES[uuid], isReady: false, membershipId: `m-${uuid}` })),
        hostUuid: "pA",
        reservedHostUuid: null,
        roomInstanceId: "inst-gbb",
        bootEpoch: "boot-gbb",
        canStart: false,
        accessType: "code",
        settingsVersion: 1,
        settings: { maxPlayers: 5, jokerCount: 1, roleCompositionMode: "auto", dayDiscussionTime: 60, dayVoteTime: 60, nightActionTime: 90 },
    }
}

// 틀 «뒤로» 값 (MobileShell 대신 맥락만 읽음), 바뀐 수도 셈
const shellBack = { current: null, changes: 0 }
function BackProbe() {
    const back = useShellBackContext()?.back ?? null
    if (back !== shellBack.current) shellBack.changes += 1
    shellBack.current = back
    return null
}

// 앞 화면(from) 다음에 /game-matching 을 쌓고 손님(나래)으로 그림 (양피지 확인 창 켬)
async function openRoomAsGuest({ from = "/roomInvite" } = {}) {
    const room = roomOf()
    const socket = fakeSocket({ acks: { get_current_room: { ok: true, room } } })
    useAuthStore.setState({ isLoggedIn: true, user: { uuid: "pB", nickname: NAMES.pB } })
    useMatchingStore.getState().setRoom(room)
    installParchmentConfirm()
    confirmHost = render(h(ParchmentConfirmHost))
    shellBack.current = null
    shellBack.changes = 0
    const page = h(ShellBackProvider, null, h(BackProbe), h(GameMatchingPage))
    view = await renderRoute(socket, page, { path: "/game-matching", before: [from] })
    await flush(10)
    return socket
}

const path = () => router.state.location.pathname
const confirmBox = () => document.querySelector('[data-parchment-confirm] [role="alertdialog"]')

// 폰 뒤로 가기 (POP 한 칸 뒤로)
async function pressPhoneBack() {
    await act(async () => { await router.navigate(-1) })
    await flush(10)
}

test("A01-M-GBB1 손님 폰 뒤로 가기 (앞 화면 = 코드 입력) → 확인 없이 leave_room, 방 목록(/multiplay), 방 정보 비움", async () => {
    const socket = await openRoomAsGuest({ from: "/roomInvite" })
    assert.ok(shellBack.current, "손님 대기방 틀 «뒤로»가 없음 (화면이 안 그려짐)")
    const opensBefore = getAppConfirmOpenCount()
    await pressPhoneBack()
    await waitUntil(() => path() === "/multiplay", { label: "방 목록으로 이동" })
    assert.equal(confirmBox(), null, "손님인데 확인 창이 뜸")
    assert.equal(getAppConfirmOpenCount() - opensBefore, 0)
    assert.equal(socket.sentOf("leave_room").length, 1, "서버에 나가기를 안 보냄 (자리가 남음)")
    assert.equal(socket.sentOf("delete_room").length, 0)
    assert.equal(useMatchingStore.getState().isInRoom, false)
})

test("A01-M-GBB2 나간 뒤 또 폰 뒤로 가기 → 대기방으로 안 돌아옴 (코드 입력 화면, leave_room 한 번만)", async () => {
    const socket = await openRoomAsGuest({ from: "/roomInvite" })
    await pressPhoneBack()
    await waitUntil(() => path() === "/multiplay", { label: "방 목록으로 이동" })
    await pressPhoneBack()
    assert.equal(path(), "/roomInvite")
    assert.equal(socket.sentOf("leave_room").length, 1)
    assert.equal(useMatchingStore.getState().isInRoom, false)
})

test("A01-M-GBB3 손님 틀 «대기방에서 뒤로»와 폰 뒤로 가기가 보내는 것·도착이 같음", async () => {
    const viaShell = await openRoomAsGuest()
    await act(async () => { shellBack.current.onClick() })
    await flush(10)
    const shellSent = viaShell.sentOf("leave_room").length
    const shellPath = path()
    resetGame(view)
    view = null
    confirmHost?.unmount()
    confirmHost = null
    const viaBack = await openRoomAsGuest()
    await pressPhoneBack()
    await flush(10)
    assert.equal(viaBack.sentOf("leave_room").length, shellSent)
    assert.equal(path(), shellPath)
    assert.equal(shellPath, "/multiplay")
})

test("A01-M-GBB4 손님 연결 끊긴 채 폰 뒤로 가기 → 틀 «뒤로»처럼 확인·알림 없이 방 목록 (leave_room 보내 둠)", async () => {
    const socket = await openRoomAsGuest()
    socket.connected = false
    await pressPhoneBack()
    await waitUntil(() => path() === "/multiplay", { label: "방 목록으로 이동" })
    assert.equal(confirmBox(), null)
    assert.equal(socket.sentOf("leave_room").length, 1)
    assert.equal(useMatchingStore.getState().isInRoom, false)
})

test("A01-M-GBB5 손님 대기방: 막기가 붙어도 틀 «뒤로» 등록은 한 번 (반복 다시 등록 없음)", async () => {
    await openRoomAsGuest()
    await flush(10)
    assert.ok(shellBack.current, "틀 «뒤로»가 없음")
    assert.equal(shellBack.changes, 1, `틀 «뒤로»가 ${shellBack.changes}번 바뀜`)
})
