// 모바일 방 만들기 설정 패널 시험: 없앤 세 칸이 안 보이고, 정원 경계·역할별 인원 합 넘음이 화면에 맞게 막힘
// 목록 A01a 모바일 A01-M-001~003 (돌리기: frontend-mobile 폴더에서 node --test tests/a01-setup-panel.test.js)
import "./helpers/mobileLoader.mjs"
import { React, render } from "./helpers/dom.mjs"
import { test, afterEach } from "node:test"
import assert from "node:assert/strict"
import { buttonNamed, buttonNames, click, pageText } from "./a00-kit.mjs"

const { default: SetupPanel } = await import("@m/domains/game/setup/components/SetupPanel.jsx")

let view = null
afterEach(() => { view?.unmount(); view = null })

// 만들기 모드 패널 그리기
function drawPanel(onCreateGame = () => {}) {
    view = render(React.createElement(SetupPanel, { isCreating: false, onCreateGame }))
    return view
}

// 단추를 n번 누름 (꺼지면 멈춤)
function pressTimes(name, n) {
    for (let i = 0; i < n; i += 1) {
        const btn = buttonNamed(name)
        assert.ok(btn, `"${name}" 단추가 없음: ${buttonNames().join(" | ")}`)
        if (btn.disabled) return
        click(btn)
    }
}

test("A01-M-001 모바일 만들기 화면 두 탭 어디에도 '불이 꺼진 무도회'·'영혼의 베팅'·'투표 공개' 칸 없음", () => {
    drawPanel()
    const seen = []
    for (const tab of ["일반", "회의&투표"]) {
        click(buttonNamed(tab))
        seen.push(pageText())
    }
    for (const text of seen) {
        for (const gone of ["불이 꺼진 무도회", "영혼의 베팅", "투표 공개"]) {
            assert.ok(!text.includes(gone), `"${gone}" 글이 보임`)
        }
    }
})

test("A01-M-002 모바일 정원 경계: 10에서 + 꺼짐, 5까지 내리면 − 꺼짐", () => {
    drawPanel()
    assert.equal(buttonNamed("최대 플레이어 수 증가").disabled, true, "정원 10인데 + 가 켜짐")
    assert.equal(buttonNamed("최대 플레이어 수 감소").disabled, false)
    pressTimes("최대 플레이어 수 감소", 5)
    const group = buttonNamed("최대 플레이어 수 감소").parentElement
    assert.match(group.textContent, /\b5\b/, "정원이 5가 아님")
    assert.equal(buttonNamed("최대 플레이어 수 감소").disabled, true, "정원 5인데 − 가 켜짐")
})

test("A01-M-003 모바일 역할별 인원 합 넘음: '귀족 수는…' 통일 + 밝은 받침·진한 글자 오류 + '게임 만들기' 꺼짐", () => {
    drawPanel()
    pressTimes("최대 플레이어 수 감소", 5)
    // 자동/직접 지정 고르기는 없앰 (사용자 결정 2026-12-05): 역할별 인원 줄이 처음부터 보임
    assert.equal(buttonNamed("역할 구성 증가"), null, "자동/직접 지정 고르기 칸이 남아 있음")
    const summaryText = pageText()
    assert.ok(summaryText.includes("귀족 수는 정원에서 지정한 역할을 뺀 나머지로 정해집니다."), "귀족 수 안내 글이 없음")
    assert.ok(!summaryText.includes("시민 수는"), "'시민 수는' 옛 문구가 남아 있음")
    pressTimes("광대 인원 증가", 1)
    pressTimes("의사 인원 증가", 2)
    pressTimes("경비원 인원 증가", 1)
    pressTimes("마녀사냥꾼 인원 증가", 1)
    const alert = document.querySelector("[data-setup-role-composition-summary] [role=alert]")
    assert.ok(alert, "오류 글이 없음")
    assert.ok(alert.textContent.trim().length > 0, "오류 글이 빔")
    assert.ok(alert.className.includes("text-[#300600]") && alert.className.includes("bg-[#fff8ec]/92"), `오류 대비 클래스 누락: ${alert.className}`)
    assert.equal(buttonNamed("게임 만들기").disabled, true, "'게임 만들기'가 켜짐")
})

// 역할 구성 칸 값 읽기 (− 단추 옆 값 칸 글의 숫자)
const roleValue = (label) => Number(buttonNamed(`${label} 감소`).parentElement.querySelector("[aria-live]").textContent.match(/\d+/)[0])
const roleValues = () => ["광대 인원", "의사 인원", "경비원 인원", "마녀사냥꾼 인원"].map(roleValue)

// 자동/직접 지정을 합침 (사용자 결정 2026-12-05): 정원별 추천 구성이 미리 들어가고, 정원을 바꾸면 다시 채움
test("A01-M-003-2 모바일 만들기: 처음 정원 10 추천 구성 J2D2G2W2, 정원 내릴 때마다 그 정원 추천 구성, 광대 수 칸 없음", () => {
    drawPanel()
    assert.equal(buttonNamed("광대(마피아) 플레이어 수 증가"), null, "광대 수 칸이 남아 있음")
    assert.deepEqual(roleValues(), [2, 2, 2, 2])
    const expected = { 9: [2, 2, 2, 1], 8: [2, 2, 1, 1], 7: [1, 1, 1, 1], 6: [1, 1, 1, 0], 5: [1, 1, 0, 0] }
    for (const maxPlayers of [9, 8, 7, 6, 5]) {
        click(buttonNamed("최대 플레이어 수 감소"))
        assert.deepEqual(roleValues(), expected[maxPlayers], `정원 ${maxPlayers}`)
    }
    assert.ok(pageText().includes("귀족: 3명 (자동 계산)"))
})

test("A01-M-003-3 모바일 만들기: 광대 1로 줄이고 만들기 → create_room 값 'custom'·roleCounts·jokerCount 1", () => {
    const created = []
    drawPanel((payload) => created.push(payload))
    click(buttonNamed("광대 인원 감소"))
    click(buttonNamed("게임 만들기"))
    assert.equal(created.length, 1)
    assert.equal(created[0].roleCompositionMode, "custom")
    assert.deepEqual(created[0].roleCounts, { JOKER: 1, DOCTOR: 2, GUARD: 2, WITCH_HUNTER: 2 })
    assert.equal(created[0].jokerCount, 1)
})
