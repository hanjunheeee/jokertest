'use strict';

// 대기방 로비 입장 어려움 시험 (PC) — 방장 뒤로 가기(삭제 확인 창 취소)·방장·손님 새 탭 로비로 명단이 줄면 남은 사람 화면 인원·방장·시작 단추가 바뀜, 밀린 옛 탭에서 누른 준비는 무시
// 목록 A10-로비-입장-방어.md 번호 A10-H-019~022 (사람 2~4 + 봇, 판 없음 — 쓰는 동안 안 돌림)
const { test, expect, ui, e2e } = require('../../helpers/fixtures');
const { expectReadable } = require('../../helpers/visible');
const { createRoomUi, botsJoinAndReady } = require('../room/roomHelpers');
const H = require('../result/_a08-hard-kit');
const K = require('../room/_a01a-kit');

const SAME_BROWSER = '같은 브라우저의 다른 창에서 접속해 현재 창의 연결이 종료되었습니다.';
// 정원 5 방 4명일 때 방장 화면의 시작 잠김 까닭 글 (화면 gameStartMessages.js startShortageMessage, 2026-12-05 정원이 다 차야 시작)
const START_LOCKED_4 = '정원 5명이 모두 모여야 시작할 수 있습니다. (지금 4명)';
const U = (x) => x.account?.uuid ?? x.uuid;
// 방장 "뒤로"·뒤로 가기 확인 창 글 (frontend matching/constants/roomMessages.js DELETE_CONFIRM)
const DELETE_CONFIRM = '방을 삭제하면 모든 참가자가 나가게 됩니다.\n삭제하시겠습니까?';

/** 대기방 화면에 방장 단추(게임시작·방 설정 변경)가 사람 눈에 보임 */
async function expectHostButtons(page) {
    await expect(H.startButton(page)).toBeVisible({ timeout: 15_000 });
    await expectReadable(H.startButton(page).getByText('게임시작', { exact: true }));
    await expectReadable(page.getByRole('button', { name: '방 설정 변경' }).getByText('방 설정 변경', { exact: true }));
}

/** 같은 브라우저 새 탭으로 로비 → 옛 탭에 뜬 알림 글 */
async function twinToLobby(person) {
    return ui.captureAlert(person.page, async () => {
        const tab = await person.context.newPage();
        await ui.gotoLobby(tab);
    }, { timeoutMs: 15_000 });
}

/** 사람 방장 방에 손님 사람들(코드 입장) + 봇들 입장 (준비 안 함) → 서버 방 값 */
async function fillRoom(host, guests, botList) {
    const room = await createRoomUi(host, {});
    for (const g of guests) await ui.joinRoomByCodeUi(g.page, room.roomCode);
    for (const bot of botList) await bot.joinByCode(room.roomCode);
    await H.expectParty(host.page, 1 + guests.length + botList.length);
    return room;
}

test('A10-H-019 사람 4 + 봇 2 = 6명 방, 방장 A 브라우저 뒤로 → 삭제 확인 창 취소면 6명·A 방장 그대로 → A 새 탭 로비로 빠짐 → 나머지 3명 화면 명단 5명, 먼저 들어온 B 화면 방장 단추 @hard @smoke', async ({ user, players, bots }) => {
    test.setTimeout(240_000);
    const a = user;
    const guests = [await players.add(), await players.add(), await players.add()];
    const room = await fillRoom(a, guests, await bots.spawn(2));
    // 2026-12-18 사용자 결정: 방장 브라우저 뒤로 가기 = 앱 안 «뒤로»와 같은 방 삭제 확인 창 (room/a01-host-browser-back) → 취소면 아무도 안 빠짐
    const asked = ui.answerConfirm(a.page, { accept: false });
    await a.page.evaluate(() => window.history.back());
    expect(await asked).toBe(DELETE_CONFIRM);
    await expect(a.page).toHaveURL(/\/game-matching/);
    expect((await e2e.roomOf(U(a)))?.roomId, '취소면 방 그대로').toBe(room.roomId);
    expect((await e2e.roomOf(U(a)))?.hostUuid, '취소면 방장 그대로').toBe(U(a));
    for (const g of guests) await H.expectParty(g.page, 6);
    // 방장이 빠지는 길: 같은 브라우저 새 탭으로 로비 (A10-H-020·024와 같은 길)
    expect(await twinToLobby(a)).toBe(SAME_BROWSER);
    await expect.poll(() => e2e.roomOf(U(a)), { message: 'A 방 자리' }).toBeNull();
    for (const g of guests) await H.expectParty(g.page, 5);
    await expect.poll(async () => (await e2e.roomOf(U(guests[0])))?.hostUuid, { message: '새 방장' }).toBe(U(guests[0]));
    await expectHostButtons(guests[0].page);
});

// 2026-12-05 정원이 다 차야 시작 (규칙 바뀜): 정원 6 방에서 손님이 빠져 5명이면 단추 꺼짐 + 까닭 글 → 방장이 정원 5로 줄이고 다시 준비 → 켜짐
test('A10-H-020 사람 2 + 봇 4 = 6명 방(정원 6) 전원 준비, 손님 A 새 탭 /lobby → 방장 B 화면 A 빠짐, 5명이라 시작 단추 꺼짐 + 까닭 글 → B 정원 5로 줄여 다시 준비 → 켜짐 @hard', async ({ user, players, bots }) => {
    test.setTimeout(240_000);
    const a = user;
    const b = await players.add();
    const botList = await bots.spawn(4);
    const room = await createRoomUi(b, { maxPlayers: 6 });
    await ui.joinRoomByCodeUi(a.page, room.roomCode);
    await botsJoinAndReady(botList, U(b), room.roomCode);
    await H.readyHumans([a, b]);
    await H.expectParty(b.page, 6);

    expect(await twinToLobby(a)).toBe(SAME_BROWSER);
    await H.expectParty(b.page, 5);
    expect(await H.seatsOf(U(b))).not.toContain(U(a));
    await expect(H.startButton(b.page)).toBeDisabled();
    await expect(b.page.getByTestId('start-locked-reason')).toHaveText('정원 6명이 모두 모여야 시작할 수 있습니다. (지금 5명)');
    // 방장이 정원을 인원으로 줄임 → 설정이 바뀌어 풀린 준비를 다시 → 시작 단추 켜짐
    await K.openEditor(b.page);
    await K.fill(b.page, { maxPlayers: 5 });
    await K.saveEditor(b.page);
    await expect.poll(async () => (await e2e.roomOf(U(b)))?.settings?.maxPlayers).toBe(5);
    await K.botsReady(botList, U(b));
    await K.readyMe(b.page);
    await expect(H.startButton(b.page)).toBeEnabled();
    await expectReadable(H.startButton(b.page).getByText('게임시작', { exact: true }));
});

test('A10-H-021 사람 2 + 봇 3 = 5명 방(정원 5) 전원 준비, 손님 A /lobby → 4명 → B 화면 시작 단추 꺼짐 + 까닭 글 "정원 5명이 모두 모여야 시작할 수 있습니다. (지금 4명)"이 읽힘 @hard', async ({ user, players, bots }) => {
    test.setTimeout(240_000);
    const a = user;
    const b = await players.add();
    const botList = await bots.spawn(3);
    // 2026-12-05 까닭 글이 정원 기준으로 바뀜 → 정원 5로 만듦
    const room = await createRoomUi(b, { maxPlayers: 5 });
    await ui.joinRoomByCodeUi(a.page, room.roomCode);
    await botsJoinAndReady(botList, U(b), room.roomCode);
    await H.readyHumans([a, b]);
    await H.expectParty(b.page, 5);

    await ui.gotoLobby(a.page);
    await H.expectParty(b.page, 4);
    const start = H.startButton(b.page);
    // 5명이 안 되면 누르기 전에 꺼 둠 (결정 2026-11-16 낮 셋째 5번), 전원 준비여도 꺼짐
    await expect(start).toBeDisabled();
    // 꺼진 까닭 글: 버튼 줄 위 한 줄, 단추에 이어져 있음 (결정「버그 7」 — 단추가 꺼진 까닭을 글로)
    const reason = b.page.getByTestId('start-locked-reason');
    await expect(reason).toHaveText(START_LOCKED_4);
    await expect(start).toHaveAttribute('aria-describedby', await reason.getAttribute('id'));
    await expectReadable(reason);
    // 누른 적이 없으니 막힘 창도 안 뜨고 판도 안 열림
    await expect(H.blockedDialog(b.page)).toHaveCount(0);
    expect(await e2e.gameOf(U(b)), '판이 안 열림').toBeNull();
});

test('A10-H-022 사람 2 + 봇 3, 손님 A 탭 1 → 탭 2 /lobby → 탭 1에서 준비 누름 → B 화면에 A 없음 그대로 @hard', async ({ user, players, bots }) => {
    test.setTimeout(240_000);
    const a = user;
    const b = await players.add();
    const room = await fillRoom(b, [a], await bots.spawn(3));
    expect(room.roomCode).toBeTruthy();

    expect(await twinToLobby(a)).toBe(SAME_BROWSER);
    await H.expectParty(b.page, 4);
    // 밀린 옛 탭: 준비 단추가 꺼져 있을 수도 있음 → 눌러 보기만 함
    await a.page.getByRole('button', { name: '준비완료' }).click({ force: true, timeout: 5000 }).catch(() => {});
    await H.expectParty(b.page, 4);
    expect(await H.seatsOf(U(b))).not.toContain(U(a));
    expect(await e2e.roomOf(U(a))).toBeNull();
});
