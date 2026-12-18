// 모바일 대기방 설정 바꾸기 화면 시험: 없앤 세 칸이 두 탭 어디에도 안 보임
// 목록 A01a 모바일 A01-M-005·006·006-2 (돌리기: frontend-mobile 폴더에서 node --test tests/a01-settings-edit.test.js)
import "./helpers/mobileLoader.mjs"
import { React, render } from "./helpers/dom.mjs"
import { test, afterEach } from "node:test"
import assert from "node:assert/strict"
import { buttonNamed, click, pageText } from "./a00-kit.mjs"

const { default: SettingsEditSheet } = await import("@m/domains/game/matching/components/settingsEdit/SettingsEditSheet.jsx")

let view = null
afterEach(() => { view?.unmount(); view = null })

test("A01-M-005 모바일 설정 바꾸기 목록 두 탭에 '불이 꺼진 무도회'·'영혼의 베팅'·'투표 공개' 없음", () => {
    view = render(React.createElement(SettingsEditSheet, {
        settingsForm: null, formResetKey: "r1", isSaving: false,
        onSubmit: () => {}, onCancel: () => {}, settingsError: null, hasPendingSettingsResult: false,
    }))
    assert.ok(buttonNamed("설정 저장"), "설정 바꾸기 화면이 안 그려짐")
    const seen = []
    for (const tab of ["일반", "회의&투표"]) {
        click(buttonNamed(tab))
        seen.push(pageText())
    }
    // 회의 탭이 정말 그려졌는지 (낮 토론 줄)
    assert.match(seen[1], /낮 토론 시간/)
    for (const text of seen) {
        for (const gone of ["불이 꺼진 무도회", "영혼의 베팅", "투표 공개"]) {
            assert.ok(!text.includes(gone), `"${gone}" 글이 보임`)
        }
    }
})

test("A01-M-006 '최대 플레이어 수' 옆 tip → 누르면 가운데 양피지 대제목 '[tip]'", () => {
    view = render(React.createElement(SettingsEditSheet, {
        settingsForm: null, formResetKey: "r1", isSaving: false,
        onSubmit: () => {}, onCancel: () => {}, settingsError: null, hasPendingSettingsResult: false,
    }))
    assert.ok(pageText().includes("최대 플레이어 수"))
    const trigger = document.querySelector('[data-testid="room-setup-tip-trigger"]')
    assert.ok(trigger?.closest("[data-setup-row]")?.textContent.includes("최대 플레이어 수"), "tip이 최대 플레이어 수 줄에 없음")
    click(trigger)
    const modal = document.querySelector('[data-testid="room-setup-tip-modal"]')
    assert.ok(modal, "tip 양피지가 안 뜸")
    assert.match(modal.textContent, /\[tip\]/)
})

test("A01-M-006-2 tip 양피지 본문 칸에 머리 글·정원별 추천 구성 6줄(CLAUDE.md 3절 표)·줄임말 풀이", () => {
    view = render(React.createElement(SettingsEditSheet, {
        settingsForm: null, formResetKey: "r1", isSaving: false,
        onSubmit: () => {}, onCancel: () => {}, settingsError: null, hasPendingSettingsResult: false,
    }))
    click(document.querySelector('[data-testid="room-setup-tip-trigger"]'))
    const body = document.querySelector('[data-testid="room-setup-tip-modal"] [data-room-setup-tip-body]')
    assert.ok(body, "본문 칸 없음")
    const rows = [...body.querySelectorAll("p")].map((p) => p.textContent)
    assert.deepEqual(rows, [
        "정원별 추천 구성",
        "5명: 광1 의1 귀3",
        "6명: 광1 의1 경1 귀3",
        "7명: 광1 의1 경1 마1 귀3",
        "8명: 광2 의2 경1 마1 귀2",
        "9명: 광2 의2 경2 마1 귀2",
        "10명: 광2 의2 경2 마2 귀2",
        "광 광대 · 의 의사 · 경 경비원 · 마 마녀사냥꾼 · 귀 귀족",
    ])
})

// 역할 구성 칸 값 읽기 (− 단추 옆 값 칸 글의 숫자)
const roleValue = (label) => Number(buttonNamed(`${label} 감소`).parentElement.querySelector("[aria-live]").textContent.match(/\d+/)[0])
const ROLE_ROWS = ["광대 인원", "의사 인원", "경비원 인원", "마녀사냥꾼 인원"]
const roleValues = () => ROLE_ROWS.map(roleValue)

// 방에 저장된 설정 폼 (정원 7·직접 J1D2G0W0)
const storedForm = () => ({
    ok: true,
    accessType: "open",
    checks: { "private-lobby": false },
    ranges: { "max-players": 7, "day-discussion-time": 60, "day-vote-time": 60, "tribunal-time": 60, "night-action-time": 90 },
    roleComposition: { mode: "custom", roleCounts: { JOKER: 1, DOCTOR: 2, GUARD: 0, WITCH_HUNTER: 0 } },
    specifiedRoleNightActionTimes: [],
})

// 자동/직접 지정을 합침 (사용자 결정 2026-12-05): 열 땐 방에 저장된 수, 정원을 바꾸면 그 정원의 추천 구성
test("A01-M-005-2 모바일 설정 바꾸기: 열면 방에 저장된 역할 수(J1D2G0W0), 고르기 칸·광대 수 칸 없음", () => {
    view = render(React.createElement(SettingsEditSheet, {
        settingsForm: storedForm(), formResetKey: "r1", isSaving: false,
        onSubmit: () => {}, onCancel: () => {}, settingsError: null, hasPendingSettingsResult: false,
    }))
    assert.deepEqual(roleValues(), [1, 2, 0, 0])
    assert.ok(pageText().includes("귀족: 4명 (자동 계산)"))
    assert.equal(buttonNamed("역할 구성 증가"), null)
    assert.equal(buttonNamed("광대(마피아) 플레이어 수 증가"), null)
})

test("A01-M-005-3 모바일 설정 바꾸기: 정원 7 → 8로 바꾸면 추천 구성 J2D2G1W1로 다시 채우고 저장 값에 실림", () => {
    const saved = []
    view = render(React.createElement(SettingsEditSheet, {
        settingsForm: storedForm(), formResetKey: "r1", isSaving: false,
        onSubmit: (form) => saved.push(form), onCancel: () => {}, settingsError: null, hasPendingSettingsResult: false,
    }))
    click(buttonNamed("최대 플레이어 수 증가"))
    assert.deepEqual(roleValues(), [2, 2, 1, 1])
    assert.ok(pageText().includes("귀족: 2명 (자동 계산)"))
    click(buttonNamed("설정 저장"))
    assert.equal(saved.length, 1)
    assert.equal(saved[0].ranges["max-players"], 8)
    assert.deepEqual(saved[0].roleComposition, { mode: "custom", roleCounts: { JOKER: 2, DOCTOR: 2, GUARD: 1, WITCH_HUNTER: 1 } })
})
