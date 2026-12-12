// 관리자 배너 광고 화면 시험: 목록 상태 글(꺼짐·기간 밖·지금 보임)·미리보기, 64KB 넘는 그림은 안 보냄, 서버가 짚은 칸 옆 오류, 지우기는 확인 창 뒤에만
// 목록 docs/게임_의도_2026-11-15/시험목록/A14-관리자.md A14-F-121~124, 돌리기(frontend): node --experimental-test-module-mocks --test tests/admin/a14-ad-banners.test.js
import test from "node:test"
import assert from "node:assert/strict"
import { h, render, screen, within, cleanup, act, fireEvent, type, press, settle, dialog, callsOf, createFakeServer } from "./a14-kit.mjs"

const { default: AdBannersPage } = await import("../../src/admin/domains/adBanners/pages/AdBannersPage.jsx")

test.afterEach(() => cleanup())
// 그림 읽기는 가짜 브라우저(jsdom) 것을 씀 (node 시험엔 FileReader가 없음, File도 jsdom 것이어야 읽힘)
globalThis.FileReader ??= window.FileReader
const fileOf = (bytes, name) => new window.File([bytes], name, { type: "image/png" })

const PATH = "/admin-api/ad-banners"
const bannerOf = (over = {}) => ({
  id: 1, title: "겨울 행사", imageType: "image/png", imageBytes: 1200, linkUrl: null,
  startsAt: null, endsAt: null, isActive: true, isLive: true, createdAt: "2026-12-01T00:00:00.000Z", ...over,
})

async function openPage(items) {
  const server = createFakeServer()
  server.answer(`GET ${PATH}`, 200, { ok: true, items })
  render(h(AdBannersPage))
  await settle()
  return server
}

const rowOf = (title) => [...document.querySelectorAll("tbody tr")].find((tr) => tr.textContent.includes(title))

// 새 배너 폼 열기 → 폼
async function openForm() {
  await press(screen.getByRole("button", { name: "새 배너" }))
  return screen.getByRole("form", { name: "새 배너" })
}
// 그림 파일 고르기 (FileReader가 읽을 때까지 기다림)
async function pickFile(form, file) {
  const input = within(form).getByLabelText("그림 파일")
  await act(async () => { fireEvent.change(input, { target: { files: [file] } }) })
  await settle(20)
}

test("A14-F-121 배너 목록: 꺼짐 / 켜짐·기간 밖 / 켜짐·지금 보임 글, 미리보기는 관리자 그림 주소, 주소 있으면 새 창 링크(noopener)·없으면 '없음'", async () => {
  await openPage([
    bannerOf({ id: 3, title: "끈 배너", isActive: false, isLive: false }),
    bannerOf({ id: 2, title: "다음 달 배너", startsAt: "2027-01-01T00:00:00.000Z", isLive: false }),
    bannerOf({ id: 1, title: "보이는 배너", linkUrl: "https://example.com/event" }),
  ])
  assert.match(rowOf("끈 배너").textContent, /꺼짐/)
  assert.match(rowOf("다음 달 배너").textContent, /기간 밖/)
  assert.match(rowOf("보이는 배너").textContent, /지금 보임/)
  assert.equal(rowOf("보이는 배너").querySelector("img").getAttribute("src"), `${PATH}/1/image`)
  const link = within(rowOf("보이는 배너")).getByRole("link", { name: "https://example.com/event" })
  assert.equal(link.getAttribute("target"), "_blank")
  assert.equal(link.getAttribute("rel"), "noopener noreferrer")
  assert.match(rowOf("끈 배너").textContent, /없음/)
})

test("A14-F-122 64KB 넘는 그림(70,000바이트) 고름 → 그림 칸 옆 알림·올리기 꺼짐·서버로 안 보냄", async () => {
  const server = await openPage([])
  const form = await openForm()
  await type(within(form).getByLabelText("이름"), "큰 그림")
  await pickFile(form, fileOf(new Uint8Array(70000), "big.png"))
  assert.match(form.textContent, /64KB 이하/)
  assert.equal(within(form).getByRole("button", { name: "올리기" }).disabled, true)
  assert.equal(form.querySelector("img"), null, "큰 그림인데 미리보기가 뜸")
  assert.equal(callsOf(server, "POST", PATH).length, 0)
})

test("A14-F-123 작은 그림 + 빈 주소 → 미리보기 뜸, 보낸 몸은 그림 글자(base64)만·주소 null / 서버가 linkUrl 칸을 짚으면 그 칸 옆 https 안내", async () => {
  const server = await openPage([])
  server.answer(`POST ${PATH}`, 400, { ok: false, code: "INVALID_AD_BANNER", message: "값을 다시 확인해 주세요.", field: "linkUrl" })
  const form = await openForm()
  await type(within(form).getByLabelText("이름"), " 겨울 행사 ")
  await pickFile(form, fileOf(new Uint8Array([0x89, 0x50, 0x4e, 0x47]), "a.png"))
  assert.ok(within(form).getByRole("img", { name: "고른 배너 미리보기" }))
  await press(within(form).getByRole("button", { name: "올리기" }))
  const [call] = callsOf(server, "POST", PATH)
  assert.deepEqual(JSON.parse(call.body), { title: "겨울 행사", imageBase64: "iVBORw==", linkUrl: null, startsAt: null, endsAt: null })
  assert.match(form.textContent, /https:\/\/로 시작하는 주소만/)
})

test("A14-F-124 지우기: 확인 창(되돌릴 수 없음 안내) → 취소면 DELETE 0번, 다시 눌러 '지우기' → DELETE 1번·목록 다시 받음", async () => {
  const server = await openPage([bannerOf({ id: 5, title: "지울 배너" })])
  server.answer(`DELETE ${PATH}/5`, 200, { ok: true, id: 5 })
  await press(screen.getByRole("button", { name: "지울 배너 지우기" }))
  assert.match(dialog().textContent, /되돌릴 수 없어요/)
  await press(within(dialog()).getByRole("button", { name: "취소" }))
  assert.equal(dialog(), null)
  assert.equal(callsOf(server, "DELETE", `${PATH}/5`).length, 0)

  const listCalls = callsOf(server, "GET", PATH).length
  await press(screen.getByRole("button", { name: "지울 배너 지우기" }))
  await press(within(dialog()).getByRole("button", { name: "지우기" }))
  assert.equal(callsOf(server, "DELETE", `${PATH}/5`).length, 1)
  assert.equal(dialog(), null)
  assert.equal(callsOf(server, "GET", PATH).length, listCalls + 1)
})
