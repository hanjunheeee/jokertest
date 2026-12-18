'use strict';

// 모바일 시작 브라우저 시험 — 4명·준비 안 함이면 "게임시작" 꺼짐 + 까닭 글, 정원 10 구성 방에 5명이면 인원 까닭 글 → 정원 줄여 켜짐, 끊긴 봇이면 막힘 시트 글이 읽힘, 5명·10명이면 판 화면, 폭 360·375·412에서 시트 글·확인 단추 읽힘
// 목록 A01a-방만들기-설정-시작.md 번호 A01-E-121~129 (사파리도: E-121), 돌리지 않고 모임만: npx playwright test --list tests/mobile/a01-start.spec.js
// 2026-12-05 정원이 다 차야 시작 (규칙 바뀜): 모바일도 인원·준비가 모자라면 "게임시작"을 미리 끄고 까닭 글(start-locked-reason) — 눌러서 막힘 시트가 뜨는 건 끊김 같은 서버 거절만
// (frontend-mobile matching/components/actions/ActionBar.jsx, 2026-12-17 빌드)
const { test, expect } = require('../../helpers/fixtures');
const { expectReadable } = require('../../helpers/visible');
const { e2e } = require('../../helpers/internal');
const { recommendedCounts, recommendedJokers } = require('../../helpers/roles');
const { blockedDialog } = require('../room/roomHelpers');
const K = require('../room/_a01a-kit');

const startButton = (page) => page.getByRole('button', { name: '게임시작' });
const J2D2G2W2 = Object.freeze({ JOKER: 2, DOCTOR: 2, GUARD: 2, WITCH_HUNTER: 2 });

/**
 * 정원이 다 차야 시작 (2026-12-05): 꺼진 "게임시작"·까닭 글 → 방장이 "방 설정 변경"에서 정원을 지금 인원 n으로 줄임
 * → 역할 줄이 n명 추천 구성으로 바뀜 → 설정이 바뀌어 풀린 준비를 다시 (봇·방장) → 단추 켜짐 (PC room/a01-start.spec.js와 같은 길)
 */
async function shrinkToPartySize(user, botList, n) {
    await K.expectStartLocked(user);
    await expect(K.startLockedReason(user.page)).toHaveText(K.startLockedText(n, 10));
    await K.openEditor(user.page);
    await K.fill(user.page, { maxPlayers: n });
    await K.saveEditor(user.page);
    await expect.poll(async () => (await e2e.roomOf(K.U(user)))?.settings?.maxPlayers).toBe(n);
    const { CITIZEN, ...recommended } = recommendedCounts(n);
    expect((await e2e.roomOf(K.U(user))).settings.roleCounts, `정원 ${n} 추천 구성`).toEqual(recommended);
    await K.botsReady(botList, K.U(user));
    await K.readyMe(user.page);
    await expect(startButton(user.page)).toBeEnabled();
    await expect(K.startLockedReason(user.page)).toHaveCount(0);
}

/** 전원 준비 5명(정원 5), 봇 하나 연결 끊음 → "게임시작" → 막힘 시트 (끊김은 서버가 눌렀을 때 거절 → 시트) */
async function disconnectedRoom(user, botList) {
    await K.readyRoom(user, botList, { maxPlayers: 5, jokers: 1 });
    botList[3].socket.disconnect();
    await expect.poll(() => botList[3].socket.connected).toBe(false);
    await startButton(user.page).click();
}

// 2026-12-05 규칙 바뀜: 옛 "누르면 막힘 시트에 인원 거절 글" → 미리 꺼진 단추 + 까닭 글 (누르지 않음)
test('A01-E-121 모바일 4명(정원 5) 전원 준비 → "게임시작" 꺼짐 + 까닭 글 "정원 5명이 … (지금 4명)" 읽힘, 막힘 시트 없음, 대기방 그대로 @safari @smoke', async ({ user, bots }) => {
    const botList = await bots.spawn(3);
    await K.readyRoom(user, botList, { maxPlayers: 5, jokers: 1 });
    await K.expectStartRejected(user, K.MSG.MIN_PLAYERS);
    await expect(K.startLockedReason(user.page)).toHaveText(K.startLockedText(4));
});

// 2026-12-05 규칙 바뀜: 준비 안 한 사람이 있어도 미리 꺼짐 + 까닭 글 (누르지 않음)
test('A01-E-122 모바일 5명 중 봇 1 준비 안 함 → "게임시작" 꺼짐 + 까닭 글 "(준비 4/5)" 읽힘, 판 안 열림', async ({ user, bots }) => {
    const botList = await bots.spawn(4);
    const room = await K.createRoomOn(user, { maxPlayers: 5, jokers: 1 });
    await K.botsJoin(botList, room.roomCode);
    await K.botsReady(botList.slice(0, 3), K.U(user));
    await K.readyMe(user.page);
    await K.expectStartRejected(user, K.MSG.NOT_READY);
    await expect(K.startLockedReason(user.page)).toHaveText(K.startNotReadyText(4, 5));
});

// 2026-12-05 규칙 바뀜: 옛 "구성 거절 글"은 이제 안 남 — 서버가 인원(정원이 다 참) → 구성 차례로 보고, 구성 합은 정원보다 클 수 없어 정원이 차면 구성은 늘 맞음
// → 인원 모자람이 먼저 막음(단추 꺼짐, 구성 막힘 시트 없음) → 정원을 5로 줄이면 역할 줄이 5명 추천 구성으로 바뀌어 단추가 켜짐 (PC A01-E-076과 같음)
test('A01-E-123 모바일 정원 10 광대2·의사2·경비원2·마녀사냥꾼2, 5명 → 구성 거절 대신 "게임시작" 꺼짐·인원 까닭 글, 막힘 시트 없음 → 정원 5로 줄이면 추천 구성으로 바뀌고 단추 켜짐', async ({ user, bots }) => {
    const botList = await bots.spawn(4);
    await K.readyRoom(user, botList, { maxPlayers: 10, custom: J2D2G2W2 });
    await K.expectStartRejected(user, K.MSG.MIN_PLAYERS);
    await shrinkToPartySize(user, botList, 5);
});

// A01-E-124~125: 정원 10 방 5명 / 10명 전원 준비 → 판 화면
// 2026-12-05 규칙 바뀜: 5명은 단추 꺼짐 + 까닭 글 → 정원 5로 줄여 시작, 10명은 바로 시작 (광대 수는 정원 10 추천 구성 그대로)
for (const [no, n] of [[124, 5], [125, 10]]) {
    const title = n < 10
        ? `A01-E-${no} 모바일 정원 10 방 ${n}명 전원 준비 → "게임시작" 꺼짐·까닭 글 → 정원 ${n}으로 줄임 → 다시 준비 → "게임시작" → 판 화면 @game`
        : `A01-E-${no} 모바일 정원 10 방 ${n}명 전원 준비 → "게임시작" → 판 화면 @game`;
    test(title, async ({ user, bots }) => {
        test.setTimeout(180_000);
        const botList = await bots.spawn(n - 1);
        const room = await K.readyRoom(user, botList, { maxPlayers: 10, jokers: recommendedJokers(10) });
        if (n < 10) await shrinkToPartySize(user, botList, n);
        const presets = K.autoRoles([user], botList, recommendedJokers(n));
        await e2e.setRoles(presets, { roomId: room.roomId });
        await startButton(user.page).click();
        await expect(user.page).toHaveURL(/\/ingame/, { timeout: 20_000 });
        const game = await e2e.gameOf(K.U(user));
        expect(game.players).toHaveLength(n);
        await K.expectRolesTaken(game.gameId, presets);
    });
}

test('A01-E-126 모바일 5명 전원 준비, 봇 1 끊김 → 연결 확인 거절 글 읽힘', async ({ user, bots }) => {
    const botList = await bots.spawn(4);
    await disconnectedRoom(user, botList);
    await K.expectStartRejected(user, K.MSG.UNAVAILABLE);
});

// A01-E-127~129: 폭마다 막힘 시트 글·확인 단추
// 2026-12-05 규칙 바뀜: 옛 막힘 시트 까닭(정원 10 구성 안 맞음)은 이제 안 생김(인원 까닭 글로 미리 꺼짐) → 아직 시트가 뜨는 거절(전원 준비 5명, 봇 1 끊김)로 봄
for (const [no, width] of [[127, 360], [128, 375], [129, 412]]) {
    test(`A01-E-${no} 모바일 폭 ${width} 막힘 시트(전원 준비 5명, 봇 1 연결 끊김) → 글·확인 단추 읽힘`, async ({ user, bots }) => {
        const page = user.page;
        await page.setViewportSize({ width, height: 812 });
        const botList = await bots.spawn(4);
        await disconnectedRoom(user, botList);
        const sheet = blockedDialog(page);
        await expect(sheet.getByRole('alert')).toHaveText(K.MSG.UNAVAILABLE);
        await expectReadable(sheet.getByRole('alert'));
        await expectReadable(sheet.getByRole('button', { name: '확인' }));
    });
}
