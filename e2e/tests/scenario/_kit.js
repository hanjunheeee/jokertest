'use strict';

// 시나리오 시험(2026-12-05) 도우미 파일: 사람 N명을 모두 진짜 브라우저 창으로 열고(PC 또는 모바일), 화면으로 방 만들기·코드 입장·준비·시작,
// 낮 투표·재판·밤 행동을 화면으로 누르고, 중요한 순간마다 화면 사진을 남김
// tests/scenario/s*.spec.js가 씀 (이름이 .spec이 아니라 시험으로 안 돎), 목록은 docs/시나리오_시험_2026-12-05.md
// 판 안 동작은 이미 검증된 도우미를 그대로 씀: 방(room/_a01a-kit) · 판 화면(mobile/_a05a-kit, PC·폰 둘 다) · 재판(ingame/_a04-multi)
const fs = require('node:fs');
const path = require('node:path');
const { expect } = require('@playwright/test');
const { openPerson } = require('../../helpers/fixtures');
const { e2e } = require('../../helpers/internal');
const { Table } = require('../../helpers/game');
const { sleep } = require('../../helpers/wait');
const ui = require('../../helpers/ui');
const R = require('../room/_a01a-kit');
const A = require('../mobile/_a05a-kit');
const M = require('../ingame/_a04-multi');
const T = require('../mobile/_talk');

// 관람 벽(tools/시험도구/관람/scenario.js)으로 볼 때만 켜지는 갈고리: SCENARIO_WATCH_HOOK=<모듈 경로>가 없으면 아무 일도 안 함
// 사람 화면을 벽으로 보내고 사진 찍는 순간 자막을 띄울 뿐, 시험 동작·기대값은 안 바꿈
const watch = process.env.SCENARIO_WATCH_HOOK ? require(process.env.SCENARIO_WATCH_HOOK) : null;
/** 지금 도는 시험 제목 (관람 벽 머리글용, 시험 밖이면 빈 글) */
const testTitle = () => { try { return require('@playwright/test').test.info().title; } catch { return ''; } };

// 사진 자리: 먼저 e2e/reports/scenario-shots/<pc|mobile>/<시나리오>/ (git 안 올라감), 실행 끝에 /mnt/project-files로 베낌
const SHOT_ROOT = process.env.SCENARIO_SHOT_DIR || path.join(__dirname, '..', '..', 'reports', 'scenario-shots');

// 단계 시간: 넉넉히 (단계는 시험 손잡이로 넘김, 화면 누르는 동안 진짜 마감이 먼저 오지 않게)
const ROOMY = Object.freeze({ discussion: 150, vote: 90, tribunal: 120, night: 120 });

// 정원별 추천 구성 (CLAUDE.md 3장, frontend setup/constants/roleComposition.js와 같음)
const RECOMMENDED = Object.freeze({
    5: { JOKER: 1, DOCTOR: 1, GUARD: 0, WITCH_HUNTER: 0 },
    6: { JOKER: 1, DOCTOR: 1, GUARD: 1, WITCH_HUNTER: 0 },
    7: { JOKER: 1, DOCTOR: 1, GUARD: 1, WITCH_HUNTER: 1 },
    8: { JOKER: 2, DOCTOR: 2, GUARD: 1, WITCH_HUNTER: 1 },
    9: { JOKER: 2, DOCTOR: 2, GUARD: 2, WITCH_HUNTER: 1 },
    10: { JOKER: 2, DOCTOR: 2, GUARD: 2, WITCH_HUNTER: 2 },
});
const ROLE_KEYS = ['JOKER', 'DOCTOR', 'GUARD', 'WITCH_HUNTER'];
const LABEL = ui.ROLE_LABELS;

const U = (p) => p.account.uuid;
const nick = (p) => p.account.nickname;
const isMobilePlat = (plat) => plat === 'mobile';

// ── 사진 ──

/**
 * 시나리오 사진기: shot(page, '라벨') → <plat>/<id>/<nn>-<라벨>.png (화면 크기 사진, 전체 쪽 아님)
 * 사진 실패는 시험을 안 깨뜨림 (사진은 증거일 뿐)
 */
function camera(plat, id) {
    const dir = path.join(SHOT_ROOT, plat, id);
    fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(dir, { recursive: true });
    if (watch) watch.begin({ plat, id, title: testTitle() });
    let n = 0;
    const shot = async (page, label) => {
        n += 1;
        const name = `${String(n).padStart(2, '0')}-${String(label).replace(/[\\/:*?"<>|\s]+/g, '_')}.png`;
        await page.screenshot({ path: path.join(dir, name), fullPage: false, animations: 'disabled', scale: 'css', timeout: 15_000 }).catch((e) => {
            console.warn(`[scenario] 사진 실패 ${id}/${name}: ${e.message.split('\n')[0]}`);
        });
        if (watch) await watch.caption(page, label);
        return name;
    };
    shot.dir = dir;
    return shot;
}

// ── 사람 열기 ──

/** 사람 n명을 각자 브라우저 창으로 (모두 로그인·로비), PC면 남은 시간 자리를 시간 바로 고정 */
async function openPlayers(browser, n, plat, opened) {
    const out = [];
    for (let i = 0; i < n; i += 1) {
        const p = await openPerson(browser, { mobile: isMobilePlat(plat), onContext: (c) => opened.push(c) });
        p.plat = plat;
        if (!isMobilePlat(plat)) await M.pinTimebar(p.page);
        if (watch) await watch.join(p, i, plat);
        out.push(p);
    }
    return out;
}

/** 창 모두 닫기 (시험 끝) */
async function closeAll(opened) {
    await Promise.all(opened.map((c) => c.close().catch(() => {})));
}

// ── 대기방 ──

/** 설정 화면 열기 (방 만들기 전) */
async function openSetup(host) {
    await R.openSetupPage(host.page);
    await R.selectTab(host.page, '일반');
}

/** 역할 줄 지금 값 { JOKER, DOCTOR, GUARD, WITCH_HUNTER } (설정 화면·설정 변경 창 둘 다) */
async function readRoleRows(page) {
    const out = {};
    for (const key of ROLE_KEYS) out[key] = await R.numberOf(page, `${LABEL[key]} 인원`);
    return out;
}

/** 귀족 자동 계산 글 "귀족: N명 (자동 계산)" */
const citizenLine = (page) => page.locator('[data-setup-role-composition-summary]').getByText(/^귀족: /);
const sumLine = (page) => page.locator('[data-setup-role-composition-summary]').getByText(/^지정한 인원 합계: /);

/** 역할 줄이 그 값인지 + 귀족 수 글이 맞는지 */
async function expectRoleRows(page, capacity, counts) {
    await expect.poll(() => readRoleRows(page), { message: '역할 줄 값' }).toEqual({ JOKER: 0, DOCTOR: 0, GUARD: 0, WITCH_HUNTER: 0, ...counts });
    const special = ROLE_KEYS.reduce((s, k) => s + (counts[k] ?? 0), 0);
    if (special <= capacity) await expect(citizenLine(page)).toHaveText(`귀족: ${capacity - special}명 (자동 계산)`);
    await expect(sumLine(page)).toHaveText(`지정한 인원 합계: ${special} / ${capacity}명`);
}

/**
 * 화면으로 방 만들기: 정원 → (custom이면 역할 줄 조정) → 시간 넉넉히 → 게임 만들기 → 대기방 → 서버 방 요약
 * @param {object} host
 * @param {{ capacity:number, custom?:object, shot?:Function }} o
 */
async function createRoom(host, { capacity, custom = null, shot = null, code = true } = {}) {
    await openSetup(host);
    await R.fill(host.page, { code, maxPlayers: capacity, ...(custom ? { custom } : {}) });
    await R.selectTab(host.page, '일반');
    const want = { ...RECOMMENDED[capacity], ...(custom ?? {}) };
    await expectRoleRows(host.page, capacity, want);
    if (shot) await shot(host.page, '방설정-역할구성');
    await R.fill(host.page, ROOMY);
    await host.page.getByRole('button', { name: '게임 만들기' }).click();
    await expect(host.page).toHaveURL(/\/game-matching/);
    await expect(host.page.getByRole('button', { name: '게임시작' })).toBeVisible();
    const room = await R.waitRoom(U(host));
    expect(room.settings.maxPlayers, '서버 정원').toBe(capacity);
    return room;
}

/** 손님들 코드 입장 (차례로, 화면으로) */
async function joinAll(guests, roomCode) {
    for (const g of guests) await ui.joinRoomByCodeUi(g.page, roomCode);
}

/** 사람들 준비 (화면 "준비완료" → "준비취소") */
async function readyAll(people) {
    await Promise.all(people.map(async (p) => {
        await ui.readyUi(p.page);
        await expect(p.page.getByRole('button', { name: '준비취소' })).toBeVisible();
    }));
}

/** 서버 방 인원이 n명이 될 때까지 */
async function waitRoomCount(hostUuid, n) {
    await expect.poll(async () => (await e2e.roomOf(hostUuid))?.players?.length ?? 0, { message: `대기방 인원 ${n}명` }).toBe(n);
}

/** 서버 방에서 모두 준비했는지 */
async function waitAllReady(hostUuid, n) {
    await expect.poll(async () => {
        const room = await e2e.roomOf(hostUuid);
        return (room?.players ?? []).filter((p) => p.isReady).length;
    }, { message: `준비 ${n}명` }).toBe(n);
}

/** 방장 화면: 시작 단추 꺼짐 + 까닭 글이 그 글 */
async function expectStartBlocked(host, text) {
    await expect(host.page.getByRole('button', { name: '게임시작' })).toBeDisabled();
    await expect(R.startLockedReason(host.page)).toHaveText(text, { timeout: 15_000 });
}

/**
 * 방장이 "게임시작" → 모두 판 화면 → Table (사람만, 봇 없음)
 * roles: { uuid: 'JOKER' … } 를 시작 전에 이 방에 예약 (서버 손잡이, 직업 수는 방 구성 안에서)
 */
async function startGame({ host, players, roles }) {
    const room = await e2e.roomOf(U(host));
    if (roles) await e2e.setRoles(roles, { roomId: room.roomId });
    await expect(host.page.getByRole('button', { name: '게임시작' })).toBeEnabled({ timeout: 15_000 });
    await host.page.getByRole('button', { name: '게임시작' }).click();
    await Promise.all(players.map((p) => expect(p.page).toHaveURL(/\/ingame/, { timeout: 30_000 })));
    const game = await e2e.gameOf(U(host));
    const t = new Table({ room, bots: [], humans: players });
    t.gameId = game.gameId;
    if (watch && roles) watch.roles(players, roles);
    if (roles) {
        const s = await t.state();
        for (const [uuid, role] of Object.entries(roles)) {
            expect(s.players.find((p) => p.uuid === uuid)?.role, `미리 정한 직업 (${uuid})`).toBe(role);
        }
    }
    return t;
}

/**
 * 사람이 방장인 방 차리기 한 번에: 방 만들기(정원·구성) → 손님 입장 → 모두 준비 → 사진(대기방) → 시작 → 역할 확인 사진 → 모두 확인
 * @returns {Promise<Table>}
 */
async function setupGame({ players, capacity, custom = null, roles, shot, revealOf = [], room: made = null }) {
    const [host, ...guests] = players;
    const room = made ?? await createRoom(host, { capacity, custom, shot });
    await joinAll(guests, room.roomCode);
    await waitRoomCount(U(host), players.length);
    await readyAll(players);
    await waitAllReady(U(host), players.length);
    if (shot) await shot(host.page, '대기방-모두준비');
    const t = await startGame({ host, players, roles });
    t.roles = roles ?? {};
    // 역할 확인 창: 찍을 사람 화면을 먼저 찍고 모두 닫음 (10초 뒤 저절로 닫힘 → 바로)
    const want = revealOf.length > 0 ? revealOf : [players[0]];
    await Promise.all(want.map((p) => expect(p.page.getByRole('dialog', { name: '내 역할 보기' })).toBeVisible({ timeout: 20_000 })));
    for (const p of want) {
        // 창 안 글에 내 직업 이름이 있는지 (정한 직업)
        const dialog = p.page.getByRole('dialog', { name: '내 역할 보기' });
        if (t.roles[U(p)]) await expect(dialog).toContainText(LABEL[t.roles[U(p)]]);
        // 광대는 동료 광대를 앎 (02 1-2): 동료 닉네임이 창에 보임
        if (t.roles[U(p)] === 'JOKER') {
            for (const ally of players.filter((x) => x !== p && t.roles[U(x)] === 'JOKER')) await expect(dialog).toContainText(nick(ally));
        }
        if (shot) await shot(p.page, `역할확인-${roleName(t, p)}`);
    }
    await Promise.all(players.map((p) => ui.readRoleReveal(p.page).catch(() => null)));
    return t;
}

/** 시작 뒤 판 요약에서 그 사람 직업 화면 이름 (setupGame 안에서 roles로 정했으면 그 값) */
function roleName(t, p) {
    return LABEL[t.roles?.[U(p)]] ?? '직업';
}

// ── 판 ──

/** 판 요약 기다림 (단계 안 넘김) */
const waitState = (t, match, message, timeout = 30_000) => A.waitState(t, match, message, timeout);

/** 그 날 낮 투표까지 넘기고 산 사람 화면마다 기권 단추가 보일 때까지 */
async function toVote(t, day = 1) {
    return M.toVote(t, day);
}

/** 화면으로 낮 표 (여럿 동시에) — pairs: [[사람, 대상 사람], ...] */
async function votes(pairs) {
    await Promise.all(pairs.map(([p, target]) => M.dayVoteUi(p.page, nick(target))));
}

/** 화면으로 기권 (구석·행동 줄 "기권" 단추) → 꺼지면 받은 것 */
async function abstain(p) {
    const button = p.page.getByRole('button', { name: '기권' }).first();
    await M.calm(p.page, async () => {
        await button.click({ timeout: 1500 });
    });
    await expect(button).toBeDisabled({ timeout: 10_000 });
}

/** 서버 표 수 (낮 투표 진행: 표 낸 사람 수) — 판 요약 dayVotes가 없으면 봇 대신 화면을 봄 */
async function dayBallots(t) {
    const s = await t.state();
    return s.dayVotes ?? null;
}

/** 낮 투표 마감을 손잡이로 바로 → 낮을 벗어난 판 요약 */
async function closeVote(t) {
    const s = await t.state();
    if (s.phase === 'DAY') await t.advance();
    return waitState(t, (g) => g.phase !== 'DAY', '낮 판정');
}

/** 재판 화면 열림까지 (모바일은 "최후의 변론" 시트를 엶) */
async function openTrial(p) {
    await expect(M.trial.win(p.page)).toBeVisible({ timeout: 20_000 });
    await M.openTrial(p.page);
}

/** 화면으로 재판 표 (여럿 동시에) — pairs: [[사람, 'GUILTY'|'NOT_GUILTY'], ...] */
async function tribunalVotes(pairs) {
    await Promise.all(pairs.map(([p, v]) => M.pressVote(p.page, v)));
}

/** 재판 마감을 손잡이로 바로 → 재판을 벗어난 판 요약 */
const closeTribunal = (t) => M.endTribunal(t);

/** 밤 그 직업 차례까지 넘김 (그 밤 dayIndex) */
async function toTurn(t, role, dayIndex) {
    return A.stepToTurn(t, role, dayIndex);
}

/** 화면으로 밤 행동 (여럿 동시에) — rows: [[사람, 대상 사람, 직업], ...] */
async function nightActs(rows) {
    await Promise.all(rows.map(([p, target, role]) => A.pickNight(p.page, nick(target), role)));
}

/** 밤 차례 마감 (그 직업 차례가 안 끝났으면 손잡이) */
async function closeTurn(t, role) {
    const s = await t.state();
    if (s.phase === 'NIGHT' && s.nightTurnRole === role) await t.advance();
    await waitState(t, (g) => !(g.phase === 'NIGHT' && g.nightTurnRole === role), `${role} 차례 끝`);
}

/** 다음 낮까지 넘김 */
async function toDay(t, dayIndex) {
    return A.night.toDay(t, { dayIndex });
}

/** 판 끝까지 넘김 */
async function toEnd(t) {
    return A.night.toEnd(t);
}

/** 화면 채팅 칸으로 말하기 (PC·폰 같은 이름: "채팅 입력"·"채팅 보내기"), 서버가 받으면 입력칸이 빔 */
async function say(p, text) {
    const box = p.page.getByRole('textbox', { name: '채팅 입력' }).first();
    await expect(async () => {
        await A.clearBlockers(p.page, { rounds: 2 });
        await expect(box).toBeEnabled({ timeout: 1000 });
        const ok = await box.evaluate((el) => !el.closest('[inert]')).catch(() => false);
        if (!ok) throw new Error('입력 칸이 잠김');
    }).toPass({ timeout: 25_000 });
    await box.fill(text);
    await p.page.getByRole('button', { name: '채팅 보내기' }).first().click();
    await expect(box).toHaveValue('', { timeout: 8_000 });
    await sleep(600);
}

/** 채팅 내역(어느 것이든)에 그 글이 보이는지 */
const chatText = (p, text) => p.page.getByRole('log', { name: '채팅 내역' }).getByText(text);
async function expectSees(p, text, timeout = 15_000) {
    await expect(chatText(p, text).first()).toBeVisible({ timeout });
}
async function expectNotSees(p, text, { waitMs = 1500 } = {}) {
    await sleep(waitMs);
    await expect(chatText(p, text)).toHaveCount(0);
}

/** 말풍선(모바일)·채팅 줄(PC) 색이 붉은 광대 색인지: 모바일은 말풍선 바탕, PC는 줄의 data-chat-channel=JOKER */
async function chatLook(p, text) {
    const target = chatText(p, text).first();
    await expect(target).toBeVisible({ timeout: 15_000 });
    if (isMobilePlat(p.plat)) {
        const bg = await target.evaluate((el) => {
            const bubble = el.closest('p') ?? el;
            return getComputedStyle(bubble).backgroundColor;
        });
        const [r, g, b] = (bg.match(/\d+/g) ?? []).map(Number);
        return { red: r > g + 40 && r > b + 40 && r < 160, bg };
    }
    const row = p.page.getByRole('log', { name: '채팅 내역' }).getByRole('listitem').filter({ hasText: text }).first();
    const channel = await row.getAttribute('data-chat-channel').catch(() => null);
    return { red: channel === 'JOKER', channel };
}

/** 결과 화면 (승패 띠·이긴 편 글) */
async function expectResultScreen(p, { win, team }) {
    await A.expectResultScreen(p.page, { outcome: win ? '승리' : '패배', team });
}

/** 판 화면을 가리는 연출 닫기 (안내 창·낮 시작·추방·사망 후 선택은 관전 계속) */
const calmDown = (p) => A.clearBlockers(p.page);

module.exports = {
    SHOT_ROOT, ROOMY, RECOMMENDED, ROLE_KEYS, LABEL, U, nick, isMobilePlat, camera, openPlayers, closeAll,
    openSetup, readRoleRows, citizenLine, sumLine, expectRoleRows, createRoom, joinAll, readyAll, waitRoomCount, waitAllReady,
    expectStartBlocked, startGame, setupGame, waitState, toVote, votes, abstain, dayBallots, closeVote, openTrial, tribunalVotes,
    closeTribunal, toTurn, nightActs, closeTurn, toDay, toEnd, say, chatText, expectSees, expectNotSees, chatLook, expectResultScreen,
    calmDown, R, A, M, T, ui, e2e, sleep,
};

// ── 투표 현황 (2026-12-03 모바일 개편: 투표 시간에 목록 줄마다 받은 표 그림, PC는 "투표 현황" 창의 "N / M명 투표함") ──

/**
 * 지금 투표 현황이 화면에 보이는지
 * PC: 구석 "투표 현황" 창을 열고 "done / total명 투표함" (누가 누굴 찍었는지는 없음)
 * 모바일: 플레이어 목록 시트의 target 줄 받은 표 그림 수 = count
 */
async function expectVoteStatus(p, { done, total, target, count, shot = null, label = '투표현황' }) {
    const page = p.page;
    if (isMobilePlat(p.plat)) {
        await expect(async () => {
            await T.openRoster(page, { timeout: 5_000 });
            const row = T.rosterRowOf(page, nick(target));
            await expect(row.locator('[data-roster-vote-receipts] img')).toHaveCount(count, { timeout: 1_500 });
        }).toPass({ timeout: 20_000 });
        if (shot) await shot(page, label);
        await T.closeRoster(page);
        return;
    }
    const panel = page.getByRole('dialog', { name: '투표 현황' }).or(page.locator('[aria-label="투표 현황"]'));
    await expect(async () => {
        await A.clearBlockers(page, { rounds: 1 });
        if (!(await page.getByText(/명 투표함$/).first().isVisible().catch(() => false))) {
            await page.getByRole('button', { name: '투표 현황 열기' }).click({ timeout: 1_500 });
        }
        await expect(page.getByText(`${done} / ${total}명 투표함`)).toBeVisible({ timeout: 1_500 });
    }).toPass({ timeout: 20_000 });
    if (shot) await shot(page, label);
    const close = page.getByRole('button', { name: '투표 현황 닫기' });
    if (await close.isVisible().catch(() => false)) await close.click().catch(() => {});
    void panel;
}

module.exports.expectVoteStatus = expectVoteStatus;

/**
 * 방장이 정원을 바꾼 뒤 방이 다 차고 모두 준비 → 방장 화면 "게임시작"이 켜져야 함 (CLAUDE.md 3장: 모자라면 정원을 줄여 시작)
 * 안 켜지면: 그 화면을 사진으로 남기고 시험은 실패로 적어 둔 채(expect.soft) 방장 화면을 새로고침해서 다음 단계를 계속 봄
 * (새로고침은 우회일 뿐, 의도는 새로고침 없이 켜지는 것)
 */
async function expectStartableAfterCapacityChange(host, shot, label = '정원바꾼뒤-시작가능') {
    const start = host.page.getByRole('button', { name: '게임시작' });
    const ok = await expect(start).toBeEnabled({ timeout: 10_000 }).then(() => true, () => false);
    if (shot) await shot(host.page, ok ? label : '버그-정원바꾼뒤에도-시작막힘');
    const reason = await R.startLockedReason(host.page).innerText().catch(() => '');
    expect.soft(ok, `정원을 바꾼 뒤 방이 다 찼는데 방장 화면 "게임시작"이 꺼져 있음 (까닭 글: "${reason}")`).toBe(true);
    if (ok) return true;
    await host.page.reload();
    await expect(host.page.getByRole('button', { name: '게임시작' })).toBeVisible({ timeout: 20_000 });
    await expect(start).toBeEnabled({ timeout: 20_000 });
    if (shot) await shot(host.page, '방장새로고침뒤-시작가능');
    return false;
}
module.exports.expectStartableAfterCapacityChange = expectStartableAfterCapacityChange;

// 아무도 안 죽은 밤 글 (frontend utils/dawnReport.js, 04 1장 11번)
const QUIET_TEXT = '지난밤 아무 일도 일어나지 않았습니다';
/** 낮 시작 "지난밤 아무 일도 일어나지 않았습니다" 글 창이 보임 (감싼 칸은 크기가 없어 글로 봄) */
async function expectQuietDawn(p, { timeout = 40_000 } = {}) {
    // 창 이름은 "단계 전환 안내"(낮 안내 창과 같음) → 확인을 누르지 않고 글로만 봄
    const text = p.page.getByText(QUIET_TEXT, { exact: true }).first();
    await expect(text).toBeVisible({ timeout });
    return text;
}
/** 그 글 창이 뜨지 않음 (낮이 온 뒤 잠깐 봄) */
async function expectNoQuietDawn(p, { waitMs = 4_000 } = {}) {
    await sleep(waitMs);
    await expect(p.page.locator('[data-ingame-dawn-report="QUIET"]')).toHaveCount(0);
}
module.exports.QUIET_TEXT = QUIET_TEXT;
module.exports.expectQuietDawn = expectQuietDawn;
module.exports.expectNoQuietDawn = expectNoQuietDawn;

// ── 더 큰 동작 묶음 ──

const S9 = require('../ingame/_a09-simple-kit');
const H8 = require('../result/_a08-hard-kit');

/**
 * 밤 한 번 돌리기: 차례가 열릴 때마다 plan[직업]()을 부르고(화면으로 누름) 그 차례가 아직 열려 있으면 손잡이로 닫음
 * plan에 없는 직업 차례는 아무도 안 낸 채 닫힘 → { turns: 열린 차례 순서, after: 밤 끝난 뒤 판 요약 }
 */
async function playNight(t, plan = {}) {
    const turns = [];
    const first = await waitState(t, (s) => s.phase === 'NIGHT', '밤 시작');
    const inNight = (s) => s.phase === 'NIGHT' && s.dayIndex === first.dayIndex;
    for (let i = 0; i < 8; i += 1) {
        const s = await waitState(t, (g) => !inNight(g) || Boolean(g.nightTurnRole), '밤 차례 열림', 40_000);
        if (!inNight(s)) return { turns, after: s };
        const role = s.nightTurnRole;
        turns.push(role);
        if (plan[role]) {
            await plan[role](s);
            await sleep(800);
        }
        const now = await t.state();
        if (now && inNight(now) && now.nightTurnRole === role) await t.advance();
        await waitState(t, (g) => !inNight(g) || g.nightTurnRole !== role, `${role} 차례 닫힘`, 40_000);
    }
    throw new Error('밤이 안 끝남');
}

/**
 * 낮 투표로 재판 열기: voters가 화면으로 defendant를 찍음 → 마감 → 재판이 그 사람으로 열림
 * @returns 판 요약 (TRIBUNAL)
 */
async function toTrial(t, defendant, voters) {
    await votes(voters.map((v) => [v, defendant]));
    const s = await closeVote(t);
    expect(s.phase, '재판이 열림').toBe('TRIBUNAL');
    expect(s.tribunal?.defendantUuid, '피고').toBe(U(defendant));
    return s;
}

/** 재판 표 (유죄·무죄 명단) → 마감 → 재판 끝 판 요약 */
async function judge(t, { guilty = [], notGuilty = [] }, { before = null } = {}) {
    await Promise.all([...guilty, ...notGuilty].map((p) => openTrial(p)));
    await tribunalVotes([...guilty.map((p) => [p, 'GUILTY']), ...notGuilty.map((p) => [p, 'NOT_GUILTY'])]);
    if (before) await before();
    return closeTribunal(t);
}

/** 재판 중 말하기: PC는 재판 창 "최후의 반론 채팅" 칸, 모바일은 채팅방 입력 줄 (고발 연출이 끝난 뒤) */
async function sayInTrial(p, text) {
    if (isMobilePlat(p.plat)) {
        await T.waitTrialTalk(p.page);
        await T.say(p.page, text);
        return;
    }
    await M.sayInTrial(p.page, text);
    await sleep(600);
}

/** 재판 중 말이 보이는지 (PC는 재판 채팅 칸, 모바일은 채팅방) */
async function expectTrialChat(p, text) {
    if (isMobilePlat(p.plat)) return expectSees(p, text);
    await expect(M.trial.chatLog(p.page)).toContainText(text, { timeout: 15_000 });
}

/** 판에서 산 채로 나가기 (확인 창 수락) → 방 목록. 재판 중 PC는 위 줄 단추가 잠겨 브라우저 뒤로 가기로 */
async function leaveGame(p, { duringTrial = false } = {}) {
    // 확인 창: PC는 양피지 확인 창(data-testid=parchment-confirm, alertdialog 이름 없음), 모바일은 alertdialog "확인", 옛날 브라우저 확인 창도 받음
    const page = p.page;
    const accept = (d) => { d.accept().catch(() => {}); };
    page.on('dialog', accept);
    const confirmBox = page.locator('[data-testid="parchment-confirm"]').or(page.getByRole('alertdialog', { name: '확인', exact: true }));
    try {
        await expect(async () => {
            if (!/\/ingame/.test(page.url())) return;
            if (await confirmBox.first().isVisible().catch(() => false)) {
                await confirmBox.first().getByRole('button', { name: '확인', exact: true }).click({ timeout: 1500 });
            } else {
                await S9.clear(page).catch(() => {});
                const exit = S9.exitButton(page);
                if (!duringTrial && !isMobilePlat(p.plat) && await exit.isVisible().catch(() => false)) await exit.click({ timeout: 1500 });
                else await page.evaluate(() => window.history.back());
                await sleep(700);
                if (await confirmBox.first().isVisible().catch(() => false)) {
                    await confirmBox.first().getByRole('button', { name: '확인', exact: true }).click({ timeout: 1500 });
                }
            }
            await expect(page).not.toHaveURL(/\/ingame/, { timeout: 2000 });
        }).toPass({ timeout: 30_000 });
    } finally {
        page.off('dialog', accept);
    }
}

/** 판 화면 탭을 닫았다가(끊김) 같은 브라우저 새 탭으로 다시 들어옴 → p.page를 새 탭으로 바꿈 */
async function reconnect(p, { awayMs = 3_000 } = {}) {
    await p.page.close();
    await sleep(awayMs);
    const page = await p.context.newPage();
    await page.goto('/ingame');
    p.page = page;
    await expect(page).toHaveURL(/\/ingame/, { timeout: 20_000 });
    return page;
}

// 방장 "뒤로" 확인 창 글 (frontend matching/constants/roomMessages.js, room/_a01b-kick-kit TEXT.deleteConfirm 과 같음)
const DELETE_CONFIRM = '방을 삭제하면 모든 참가자가 나가게 됩니다.\n삭제하시겠습니까?';
// 대기방 끊김 자리 남김 (backend ROOM_RECONNECT_GRACE_MS 15초, room/_a01b-kick-kit ROOM_GRACE_MS)
const ROOM_GRACE_MS = 15_000;

/** 대기방 "뒤로" 단추 (PC 왼쪽 아래 "멀티플레이 선택으로 돌아가기", 모바일 아래 줄 "대기방에서 뒤로") */
function waitingBackButton(p) {
    return p.page.getByRole('button', { name: isMobilePlat(p.plat) ? '대기방에서 뒤로' : '멀티플레이 선택으로 돌아가기' });
}

/**
 * 방장이 대기방 "뒤로" → 방 삭제 확인 창 (2026-12 사용자 결정: 방장 "뒤로" = 방 삭제, room A01-E-628)
 * accept=false면 취소 → 대기방·방 그대로, true면 확인 → 방 목록·방 없어짐 → 창 글
 */
async function hostBackAsksDelete(p, { accept = false } = {}) {
    const roomBefore = await e2e.roomOf(U(p));
    const asked = ui.answerConfirm(p.page, { accept, timeout: 30_000 });
    await waitingBackButton(p).click();
    const text = await asked;
    expect(text, '방장 "뒤로" 확인 창 글').toBe(DELETE_CONFIRM);
    if (accept) {
        await expect(p.page).toHaveURL(/\/multiplay/, { timeout: 15_000 });
        await expect.poll(() => e2e.roomOf(U(p))).toBeNull();
    } else {
        await expect(p.page).toHaveURL(/\/game-matching/);
        expect((await e2e.roomOf(U(p)))?.roomId, '취소면 방 그대로').toBe(roomBefore?.roomId);
        expect((await e2e.roomOf(U(p)))?.hostUuid, '취소면 방장 그대로').toBe(U(p));
    }
    return text;
}

/**
 * 대기방에서 연결이 끊겨 빠짐 (탭 닫음 → 15초 자리 남김 지나 방에서 빠짐) — 방장이면 먼저 들어온 사람이 방장 (room A01-H-507과 같은 길)
 * 탭을 닫으므로 p.page는 더 못 씀, 다시 쓰려면 p.context.newPage()
 */
async function dropFromWaitingRoom(p, { other }) {
    await p.page.close();
    await expect.poll(async () => (await e2e.roomOf(U(other)))?.players?.some((x) => x.uuid === U(p)) ?? false, {
        message: `끊긴 사람이 ${ROOM_GRACE_MS / 1000}초 뒤 방에서 빠짐`,
        timeout: ROOM_GRACE_MS + 15_000,
    }).toBe(false);
}

/** 사망 후 선택 창이 뜨면 "관전 계속하기" (사진을 찍으려면 shot) */
async function keepWatching(p, shot = null, label = '사망후선택') {
    const dialog = p.page.getByRole('dialog', { name: '사망 후 선택' });
    await expect(async () => {
        await p.page.locator('[data-ingame-tribunal-expulsion]').first().click({ timeout: 300, force: true }).catch(() => {});
        await ui.closeOverlays(p.page, { keepWatching: false, rounds: 1, clickTimeoutMs: 500 });
        await A.passDawn(p.page);
        await expect(dialog).toBeVisible({ timeout: 1_000 });
    }).toPass({ timeout: 45_000 });
    if (shot) await shot(p.page, label);
    await dialog.getByRole('button', { name: '관전 계속하기' }).click();
    await expect(dialog).toBeHidden();
}

/** 결과 화면까지 와서 광고(모바일)를 닫음 */
async function atResult(p) {
    await A.expectResultScreen(p.page, { outcome: /^(승리|패배)$/, team: /진영 승리$/ }).catch(async () => {
        await expect(p.page).toHaveURL(/\/gameresult/, { timeout: 60_000 });
    });
    await ui.closeResultAd(p.page);
}

module.exports.playNight = playNight;
module.exports.toTrial = toTrial;
module.exports.judge = judge;
module.exports.sayInTrial = sayInTrial;
module.exports.expectTrialChat = expectTrialChat;
module.exports.leaveGame = leaveGame;
module.exports.reconnect = reconnect;
module.exports.hostBackAsksDelete = hostBackAsksDelete;
module.exports.dropFromWaitingRoom = dropFromWaitingRoom;
module.exports.keepWatching = keepWatching;
module.exports.atResult = atResult;
module.exports.S9 = S9;
module.exports.H8 = H8;

/** 판 직업 수가 그 구성인지 (서버 판 요약) */
async function expectComposition(t, counts) {
    const s = await t.state();
    const n = (role) => s.players.filter((p) => p.role === role).length;
    expect({ JOKER: n('JOKER'), DOCTOR: n('DOCTOR'), GUARD: n('GUARD'), WITCH_HUNTER: n('WITCH_HUNTER'), CITIZEN: n('CITIZEN') }, '판 직업 구성')
        .toEqual({ JOKER: 0, DOCTOR: 0, GUARD: 0, WITCH_HUNTER: 0, CITIZEN: 0, ...counts });
}
module.exports.expectComposition = expectComposition;

/** 역할 맵 만들기: rolesOf(ps, ['CITIZEN','JOKER',…]) → { uuid: role } */
function rolesOf(ps, list) {
    return Object.fromEntries(ps.map((p, i) => [U(p), list[i]]));
}
module.exports.rolesOf = rolesOf;

/** 설정 화면에서 이미 칸을 맞춘 뒤: 시간 넉넉히 → 게임 만들기 → 대기방 → 서버 방 요약 */
async function finishCreate(host, capacity) {
    await R.fill(host.page, ROOMY);
    await host.page.getByRole('button', { name: '게임 만들기' }).click();
    await expect(host.page).toHaveURL(/\/game-matching/);
    const room = await R.waitRoom(U(host));
    expect(room.settings.maxPlayers, '서버 정원').toBe(capacity);
    return room;
}
module.exports.finishCreate = finishCreate;

/**
 * 그 사람이 죽은 것으로 보이는지
 * PC: 판 카드 상태 dead (+ 보임), 모바일: 플레이어 목록 줄에 사망 표시(data-roster-dead·사망 띠 그림 — 2026-12-03 개편으로 "사망" 글 대신 그림)
 */
async function expectDead(p, target, { timeout = 45_000 } = {}) {
    if (!isMobilePlat(p.plat)) return A.expectDeadShown(p.page, nick(target));
    await expect(async () => {
        await A.clearBlockers(p.page);
        await T.openRoster(p.page, { timeout: 5_000 });
        const row = T.rosterRowOf(p.page, nick(target));
        await expect(row).toHaveAttribute('data-roster-dead', '', { timeout: 1_500 });
        await expect(row.locator('[data-roster-death-badge]')).toBeVisible({ timeout: 1_000 });
    }).toPass({ timeout });
}
module.exports.expectDead = expectDead;
