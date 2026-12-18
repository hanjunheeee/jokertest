'use strict';

// 방 설정 바꾸기 어려운 브라우저 시험 (사람 여럿) — 바꾸면 손님 준비 풀림 → 다시 준비 → 시작, 저장·준비가 겹침, 정원 줄이는 순간 입장, PC 방장·모바일 손님, 저장 답 잃음
// 목록 A01a-방만들기-설정-시작.md 번호 A01-H-001~004·014 (@hard), 돌리지 않고 모임만: npx playwright test --list tests/room/a01-hard-settings.spec.js
const { test, expect, ui } = require('../../helpers/fixtures');
const { e2e } = require('../../helpers/internal');
const { botsJoinAndReady } = require('./roomHelpers');
const K = require('./_a01a-kit');
// 화면 소켓 길목(답 붙잡기·끊기·다시 붙이기)은 추방 도우미 것 그대로 — 오프라인 흉내(context.setOffline)는 이미 열린 웹소켓을 못 끊음
const { socketGate } = require('./_a01b-kick-kit');

const roomOfHost = (host) => e2e.roomOf(K.U(host));
const isReadyIn = (room, who) => Boolean(room?.players.find((p) => p.uuid === K.U(who))?.isReady);

// 2026-12-05 정원이 다 차야 시작 → 옛 "정원 8로 바꾸고 7명 시작" 대신 정원을 인원(7)으로 줄여 시작 (뜻: 설정 바꾸면 손님 준비 풀림 → 다시 준비 → 시작)
test('A01-H-001 사람 2 + 봇 5 = 7명 (정원 10): B 준비 → A 정원 7로 → B 준비 풀림 → B 다시 준비 → A 시작 → 둘 다 판 @game @hard @smoke', async ({ user, players, bots }) => {
    test.setTimeout(240_000);
    const A = user;
    const B = await players.add();
    const room = await K.createRoomOn(A, { maxPlayers: 10, jokers: 1 });
    await ui.joinRoomByCodeUi(B.page, room.roomCode);
    const botList = await bots.spawn(5);
    await botsJoinAndReady(botList, K.U(A), room.roomCode);
    await K.readyMe(B.page);

    // 정원 10에 7명 → 시작 단추 꺼짐 (정원이 다 차야 시작)
    await K.readyMe(A.page);
    await K.expectStartLocked(A);
    await K.openEditor(A.page);
    await K.fill(A.page, { maxPlayers: 7 });
    await K.saveEditor(A.page);
    await expect(B.page.getByRole('button', { name: '준비완료' })).toBeVisible();
    await expect.poll(async () => isReadyIn(await roomOfHost(A), B)).toBe(false);

    await K.readyMe(B.page);
    await K.botsReady(botList, K.U(A));
    await K.readyMe(A.page);
    const presets = K.autoRoles([A, B], botList);
    await e2e.setRoles(presets, { roomId: room.roomId });
    await A.page.getByRole('button', { name: '게임시작' }).click();
    for (const p of [A, B]) await expect(p.page).toHaveURL(/\/ingame/, { timeout: 20_000 });
    const game = await e2e.gameOf(K.U(A));
    expect(game.players).toHaveLength(7);
    expect((await e2e.gameOf(K.U(B)))?.gameId).toBe(game.gameId);
    await K.expectRolesTaken(game.gameId, presets);
});

test('A01-H-002 사람 2 + 봇 3 = 5명: A 저장과 B 준비를 같은 때 → 끝에 B 서버 준비 = B 화면 단추, 옛 버전 준비는 안 남음 @hard', async ({ user, players, bots }) => {
    const A = user;
    const B = await players.add();
    const room = await K.createRoomOn(A, { maxPlayers: 10, jokers: 1 });
    await ui.joinRoomByCodeUi(B.page, room.roomCode);
    await botsJoinAndReady(await bots.spawn(3), K.U(A), room.roomCode);
    await K.openEditor(A.page);
    await K.fill(A.page, { maxPlayers: 9 });
    await Promise.all([
        A.page.getByRole('button', { name: '설정 저장', exact: true }).click(),
        B.page.getByRole('button', { name: '준비완료' }).click(),
    ]);
    await expect.poll(async () => (await roomOfHost(A))?.settings?.maxPlayers).toBe(9);
    // 화면과 서버가 같은 상태로 멈출 때까지
    await expect(async () => {
        const live = await roomOfHost(A);
        const ready = isReadyIn(live, B);
        await expect(B.page.getByRole('button', { name: ready ? '준비취소' : '준비완료' })).toBeVisible({ timeout: 1000 });
    }).toPass({ timeout: 15_000 });
    const live = await roomOfHost(A);
    expect(live.settingsVersion, '설정은 한 번 바뀜').toBe(room.settingsVersion + 1);
    // 봇 셋은 설정이 바뀌어 풀렸어야 함 (옛 버전 준비가 남지 않음)
    expect(live.players.filter((p) => ![K.U(A), K.U(B)].includes(p.uuid) && p.isReady)).toHaveLength(0);
});

test('A01-H-003 6명 방에서 A가 정원 6 저장하는 순간 C가 코드 입장 → 저장·입장 둘 다 되진 않음 @hard', async ({ user, players, bots }) => {
    const A = user;
    const B = await players.add();
    const C = await players.add();
    const room = await K.createRoomOn(A, { maxPlayers: 10, jokers: 1 });
    await ui.joinRoomByCodeUi(B.page, room.roomCode);
    // A + B + 봇 4 = 6명 (봇 3이면 C가 들어와도 6명이라 둘 다 됨 → 겨루기가 안 생김, 보고에 적음)
    await botsJoinAndReady(await bots.spawn(4), K.U(A), room.roomCode);
    await expect.poll(async () => (await roomOfHost(A))?.players.length).toBe(6);
    await K.openEditor(A.page);
    await K.fill(A.page, { maxPlayers: 6 });
    // C 화면: 코드 입력까지 해 두고 "참여하기"만 남김, 뜬 알림은 닫기만
    C.page.on('dialog', (d) => { d.accept().catch(() => {}); });
    await C.page.goto('/roomInvite');
    await C.page.getByRole('textbox', { name: /방 코드/ }).first().click();
    await C.page.keyboard.type(room.roomCode);
    await Promise.all([
        A.page.getByRole('button', { name: '설정 저장', exact: true }).click(),
        C.page.getByRole('button', { name: '참여하기' }).click(),
    ]);
    // 둘 중 하나로 정리될 때까지
    await expect.poll(async () => {
        const live = await roomOfHost(A);
        const cIn = live.players.some((p) => p.uuid === K.U(C));
        return live.settings.maxPlayers === 6 || cIn;
    }, { timeout: 15_000 }).toBe(true);
    await expect(async () => {
        const live = await roomOfHost(A);
        const cIn = live.players.some((p) => p.uuid === K.U(C));
        expect(live.settings.maxPlayers === 6 && cIn, '정원 6 저장과 C 입장이 둘 다 됨').toBe(false);
        expect(live.players.length).toBeLessThanOrEqual(live.settings.maxPlayers);
        if (cIn) {
            await expect(A.page.getByRole('alert').filter({ hasText: K.MSG.BELOW_OCCUPANCY(7) })).toBeVisible({ timeout: 1000 });
        } else {
            await expect(C.page).not.toHaveURL(/\/game-matching/, { timeout: 1000 });
        }
    }).toPass({ timeout: 15_000 });
});

test('A01-H-004 PC 방장 A + 모바일 손님 B + 봇 3: A 정원 8로 → B 휴대폰 화면 "5/8"·준비 풀림 @hard', async ({ user, players, bots }) => {
    const A = user;
    const B = await players.add({ mobile: true });
    const room = await K.createRoomOn(A, { maxPlayers: 10, jokers: 1 });
    await ui.joinRoomByCodeUi(B.page, room.roomCode);
    await botsJoinAndReady(await bots.spawn(3), K.U(A), room.roomCode);
    await K.readyMe(B.page);
    // "앉은 수/정원" 글은 화면에서 빠짐 (2026-12-03) → B 화면 인원 + 서버 정원
    await K.expectCapacity(B.page, K.U(A), 5, 10);
    await K.openEditor(A.page);
    await K.fill(A.page, { maxPlayers: 8 });
    await K.saveEditor(A.page);
    await K.expectCapacity(B.page, K.U(A), 5, 8);
    await expect(B.page.getByRole('button', { name: '준비완료' })).toBeVisible();
    expect(isReadyIn(await roomOfHost(A), B)).toBe(false);
});

test('A01-H-014 사람 2 + 봇 3: A 저장 답이 오기 전에 A 연결이 끊겼다 붙음 → 결과 다시 묻기로 A 화면 새 설정, B 화면과 같음 @hard', async ({ user, players, bots }) => {
    const A = user;
    const B = await players.add();
    // A 화면 소켓 길목은 방 만들기 전에 (그 뒤 새 소켓이 이 길로 감)
    const gate = await socketGate(A.page);
    const room = await K.createRoomOn(A, { maxPlayers: 10, jokers: 1 });
    await ui.joinRoomByCodeUi(B.page, room.roomCode);
    await botsJoinAndReady(await bots.spawn(3), K.U(A), room.roomCode);
    await K.openEditor(A.page);
    await K.fill(A.page, { maxPlayers: 8 });
    // 서버 → A 화면 값을 붙잡아 저장 답이 A에 안 닿게 함 (요청은 서버에 감)
    gate.hold();
    await A.page.getByRole('button', { name: '설정 저장', exact: true }).click();
    // 서버는 받아 저장함 → 서버 정원 8을 보고 A 소켓을 끊음 (붙잡은 답은 끊긴 소켓과 함께 버려짐 = 답 잃음)
    // ("앉은 수/정원" 글은 화면에서 빠짐 2026-12-03 → 서버 값으로 봄)
    await K.expectCapacity(B.page, K.U(A), 5, 8);
    await gate.cut();
    gate.release();
    // 대기방 자리 남김 15초 안에 다시 붙임 — 단추(저장 답 기다림 8초)를 본 뒤 풀면 다시 붙기 간격이 늘어나 15초를 넘겨 방에서 빠짐
    await gate.restore();
    // 답을 못 받은 채 끊겼으니 "설정 저장 결과 확인" 단추가 뜸 (다시 붙은 뒤에도 그 답은 안 옴)
    await expect(A.page.getByRole('button', { name: '설정 저장 결과 확인' })).toBeVisible({ timeout: 15_000 });
    await expect(async () => {
        // 답을 못 받았으면 "설정 저장 결과 확인" 단추가 뜸 → 누르면 결과를 다시 물음
        const verify = A.page.getByRole('button', { name: '설정 저장 결과 확인' });
        if (await verify.isVisible().catch(() => false)) await verify.click({ timeout: 1000 });
        await expect(verify).toHaveCount(0, { timeout: 2000 });
    }).toPass({ timeout: 30_000 });
    // A 화면이 새 설정을 가졌는지: 정원 글이 빠져(2026-12-03) "방 설정 변경" 창을 다시 열어 정원 칸 값으로 봄
    await K.openEditor(A.page);
    expect(await K.numberOf(A.page, K.L.MAX), 'A 화면 정원 칸').toBe(8);
    await A.page.keyboard.press('Escape');
    await K.expectCapacity(A.page, K.U(A), 5, 8);
    await K.expectCapacity(B.page, K.U(A), 5, 8);
    expect((await roomOfHost(A)).settings.maxPlayers).toBe(8);
});
