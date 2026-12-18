// 모바일 대기방: 방장이 폰·브라우저 "뒤로 가기" → 틀 «대기방에서 뒤로»와 같은 양피지 방 삭제 확인 창 (2026-12-18)
// 예전: 확인 창 없이 이전 화면(/game-setup)으로 가고 방장만 빠져 방이 다음 사람에게 넘어감
// 돌리기: frontend-mobile 폴더에서 node --test tests/a01-host-browser-back.test.js
import "./helpers/mobileLoader.mjs"
import { React, act, render } from "./helpers/dom.mjs"
import { test, afterEach } from "node:test"
import assert from "node:assert/strict"
import { buttonNamed, click, flush, textOf, waitUntil } from "./a00-kit.mjs"
import { fakeSocket, renderRoute, resetGame, router, useAuthStore } from "./a00-game.mjs"

const { default: GameMatchingPage } = await import("@m/domains/game/matching/pages/GameMatchingPage.jsx")
const { ShellBackProvider, useShellBackContext } = await import("@m/shared/layouts/mobileShellBack.jsx")
const { default: ParchmentConfirmHost } = await import("@m/shared/ui/modal/parchment/ParchmentConfirmHost.jsx")
const { installParchmentConfirm, getParchmentConfirmState, resolveParchmentConfirm } = await import("@m/shared/ui/modal/parchment/parchmentConfirm.js")
const { setAppConfirmHandler, getAppConfirmOpenCount } = await import("@/shared/utils/appConfirm.js")
const { useMatchingStore } = await import("@/domains/game/matching/store/matchingStore.js")

const h = React.createElement
const DELETE_CONFIRM = "방을 삭제하면 모든 참가자가 나가게 됩니다.\n삭제하시겠습니까?"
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

// 서버 방 값 모양: 정원 5, 3명 (방장 가람)
function roomOf() {
    return {
        roomId: "room-hbb",
        roomCode: "HB12CD",
        title: "가람의 방",
        players: ["pA", "pB", "pC"].map((uuid) => ({ uuid, nickname: NAMES[uuid], isReady: false, membershipId: `m-${uuid}` })),
        hostUuid: "pA",
        reservedHostUuid: null,
        roomInstanceId: "inst-hbb",
        bootEpoch: "boot-hbb",
        canStart: false,
        accessType: "open",
        settingsVersion: 1,
        settings: { maxPlayers: 5, jokerCount: 1, roleCompositionMode: "auto", dayDiscussionTime: 60, dayVoteTime: 60, nightActionTime: 90 },
    }
}

// 틀 «뒤로» 값 (MobileShell 대신 맥락만 읽음)
const shellBack = { current: null }
function BackProbe() {
    shellBack.current = useShellBackContext()?.back ?? null
    return null
}

// /game-setup 다음에 /game-matching 을 쌓고 그림 (양피지 확인 창 켬)
async function openRoom({ me = "pA", acks = {} } = {}) {
    const room = roomOf()
    const socket = fakeSocket({ acks: { get_current_room: { ok: true, room }, ...acks } })
    useAuthStore.setState({ isLoggedIn: true, user: { uuid: me, nickname: NAMES[me] } })
    useMatchingStore.getState().setRoom(room)
    installParchmentConfirm()
    confirmHost = render(h(ParchmentConfirmHost))
    const page = h(ShellBackProvider, null, h(BackProbe), h(GameMatchingPage))
    view = await renderRoute(socket, page, { path: "/game-matching", before: ["/game-setup"] })
    await flush(10)
    return socket
}

const path = () => router.state.location.pathname
const confirmBoxes = () => document.querySelectorAll('[data-parchment-confirm] [role="alertdialog"]')
const confirmBox = () => confirmBoxes()[0] ?? null
const confirmButton = (label) => [...(confirmBox()?.querySelectorAll("button") ?? [])].find((b) => textOf(b) === label) ?? null

// 폰 뒤로 가기 (POP 한 칸 뒤로)
async function pressPhoneBack() {
    await act(async () => { await router.navigate(-1) })
    await flush(10)
}

test("A01-M-HBB1 방장 폰 뒤로 가기 → 대기방에 머물고 양피지 삭제 확인 창, '취소'면 방·방장 그대로, 다시 뒤로 가기도 같은 창", async () => {
    const socket = await openRoom()
    await pressPhoneBack()
    assert.equal(path(), "/game-matching")
    assert.ok(confirmBox(), "확인 창이 안 뜸")
    assert.equal(confirmBox().querySelector("p").textContent, DELETE_CONFIRM)
    click(confirmButton("취소"))
    await flush(5)
    assert.equal(confirmBox(), null, "취소했는데 창이 남음")
    assert.equal(socket.sentOf("delete_room").length, 0)
    assert.equal(socket.sentOf("leave_room").length, 0)
    assert.equal(useMatchingStore.getState().isInRoom, true)
    assert.equal(useMatchingStore.getState().hostUuid, "pA")
    assert.ok(buttonNamed("방 삭제하기"), "방장 단추가 사라짐")

    await pressPhoneBack()
    assert.equal(path(), "/game-matching")
    assert.equal(confirmBox()?.querySelector("p").textContent, DELETE_CONFIRM)
})

test("A01-M-HBB2 방장 폰 뒤로 가기 → '확인'이면 delete_room 보내고 방 목록(/multiplay)으로 (기존 삭제 흐름)", async () => {
    const socket = await openRoom({ acks: { delete_room: { ok: true } } })
    await pressPhoneBack()
    socket.acks.get_current_room = { ok: true, room: null }
    click(confirmButton("확인"))
    await flush(5)
    assert.equal(socket.sentOf("delete_room").length, 1)
    await waitUntil(() => path() === "/multiplay", { label: "방 목록으로 이동" })
    assert.equal(useMatchingStore.getState().isInRoom, false)
})

test("A01-M-HBB3 확인 창이 떠 있을 때 또 뒤로 가기 → 창 하나 그대로, 그 창 '취소'가 그대로 답함", async () => {
    const socket = await openRoom()
    const opensBefore = getAppConfirmOpenCount()
    await pressPhoneBack()
    const firstBox = confirmBox()
    await pressPhoneBack()
    await pressPhoneBack()
    assert.equal(path(), "/game-matching")
    assert.equal(getAppConfirmOpenCount() - opensBefore, 1, "확인 창을 또 열어 앞 창을 덮음")
    assert.equal(confirmBoxes().length, 1)
    assert.equal(confirmBox(), firstBox, "창이 새로 열림")
    click(confirmButton("취소"))
    await flush(5)
    assert.equal(confirmBox(), null, "취소했는데 창이 남음 (앞 창 답이 사라짐)")
    assert.equal(socket.sentOf("delete_room").length, 0)
})

test("A01-M-HBB4 틀 «대기방에서 뒤로»로 띄운 창이 떠 있을 때 폰 뒤로 가기 → 창 하나 그대로", async () => {
    await openRoom()
    const opensBefore = getAppConfirmOpenCount()
    await act(async () => { shellBack.current.onClick() })
    await flush(5)
    const firstBox = confirmBox()
    assert.ok(firstBox)
    await pressPhoneBack()
    assert.equal(path(), "/game-matching")
    assert.equal(getAppConfirmOpenCount() - opensBefore, 1, "확인 창을 또 열어 앞 창을 덮음")
    assert.equal(confirmBox(), firstBox)
})

// 2026-12-18 사용자 결정으로 바뀜: 참가자도 막고 틀 «뒤로»처럼 나감 (예전 기대 = 막지 않고 /game-setup, 자세한 것은 a01-guest-browser-back.test.js)
test("A01-M-HBB5 참가자 폰 뒤로 가기 → 삭제 확인 창 없이 틀 «뒤로»처럼 leave_room·방 목록", async () => {
    const socket = await openRoom({ me: "pB" })
    await pressPhoneBack()
    await waitUntil(() => path() === "/multiplay", { label: "방 목록으로 이동" })
    assert.equal(confirmBox(), null)
    assert.equal(socket.sentOf("leave_room").length, 1)
    assert.equal(socket.sentOf("delete_room").length, 0)
})

test("A01-M-HBB6 방장 연결 끊긴 채 폰 뒤로 가기 → 틀 «뒤로»처럼 확인 없이 방 목록으로, delete_room 안 보냄", async () => {
    const socket = await openRoom()
    socket.connected = false
    await pressPhoneBack()
    await waitUntil(() => path() === "/multiplay", { label: "방 목록으로 이동" })
    assert.equal(confirmBox(), null)
    assert.equal(socket.sentOf("delete_room").length, 0)
    assert.equal(useMatchingStore.getState().isInRoom, false)
})
