// 대기방 "뒤로"·방 삭제 함수가 다시 그려도 그대로인지 보는 시험 (2026-12-17 모바일 무한 다시 그리기 버그)
// 모바일 틀이 handleBack 이 바뀔 때마다 «뒤로»를 다시 등록해서, 그릴 때마다 새로 만들어지면 끝없이 다시 그림
// 돌리기: node --experimental-test-module-mocks --test tests/a01-room/bugfix-2026-12-17-back-stable.test.js
import test from "node:test"
import assert from "node:assert/strict"
import { dom } from "../helpers/domSetup.mjs"

const React = await import("react")
const { renderHook, act, cleanup } = await import("@testing-library/react")
const { MemoryRouter } = await import("react-router-dom")
const { useMatchingPage } = await import("../../src/domains/game/matching/hooks/useMatchingPage.js")
const { useMatchingStore } = await import("../../src/domains/game/matching/store/matchingStore.js")
const { useFakeSocket, signIn, resetAll, roomOf, installDialogs, installFakeFetch, flush } = await import("./a01b-helpers.mjs")
const { setAppConfirmHandler } = await import("../../src/shared/utils/appConfirm.js")

const h = React.createElement
test.afterEach(() => {
  cleanup()
  resetAll()
  setAppConfirmHandler(null)
})

// 대기방 화면 훅 그리기 (방 확인 답은 바로 줌)
async function setupPage(me) {
  signIn(me)
  const dialogs = installDialogs(dom)
  installFakeFetch()
  const fake = useFakeSocket()
  const room = roomOf({ n: 5, max: 6 })
  fake.answer("get_current_room", { ok: true, room })
  useMatchingStore.getState().setRoom(room)
  const wrapper = ({ children }) => h(MemoryRouter, { initialEntries: ["/game-matching"] }, children)
  const view = renderHook(() => useMatchingPage(), { wrapper })
  await act(async () => { await flush() })
  return { fake, view, dialogs }
}

for (const me of ["host", "guest-1"]) {
  test(`BUG-1217-LOOP2 ${me === "host" ? "방장" : "참가자"}: 아무것도 안 바뀐 채 다시 그려도 handleBack·deleteRoom 이 같은 함수`, async () => {
    const { view } = await setupPage(me)
    const first = view.result.current
    await act(async () => { view.rerender() })
    const second = view.result.current
    assert.equal(second.deleteRoom, first.deleteRoom, "deleteRoom 이 다시 그릴 때마다 새로 만들어짐")
    assert.equal(second.handleBack, first.handleBack, "handleBack 이 다시 그릴 때마다 새로 만들어짐")
  })
}

test("BUG-1217-LOOP2b 처음 그린 deleteRoom 을 붙잡아 둔 채 불러도 지금 연결로 삭제 확인·delete_room (옛 값으로 안 돎)", async () => {
  const { fake, view, dialogs } = await setupPage("host")
  const kept = view.result.current.deleteRoom
  await act(async () => { view.rerender() })
  fake.answer("delete_room", { ok: true })
  await act(async () => { await kept(); await flush() })
  assert.deepEqual(dialogs.confirms, ["방을 삭제하면 모든 참가자가 나가게 됩니다.\n삭제하시겠습니까?"])
  assert.equal(fake.sentOf("delete_room").length, 1)
})
