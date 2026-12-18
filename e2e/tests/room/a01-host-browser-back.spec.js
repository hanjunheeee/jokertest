'use strict';

// 방장 대기방 브라우저·폰 "뒤로 가기"(history.back) 시험 — 앱 안 «뒤로» 단추와 같은 방 삭제 확인 창 (2026-12-18 사용자 결정)
// 취소면 주소·방·방장 그대로(다시 뒤로 가기도 같은 창), 확인이면 방 삭제 → 방 목록, 창이 떠 있을 때 또 뒤로 가기 → 창 하나 그대로
// 예전: 확인 창 없이 /game-setup 으로 가고 방장만 빠져 방이 다음 사람에게 넘어감 (scratchpad browser-check-3 b04-m·b07-m·b08-pc)
// PC는 user(데스크톱 프로젝트), 폰은 players.add({ mobile: true }) — 같은 파일에서 둘 다 (사람 1 + 봇 2, 판 안 씀)
// 아래 손님 칸(A01-E-GBB): 손님 뒤로 가기 = 확인 없이 방 나가기 → 방 목록 (2026-12-18 사용자 결정, 앞 화면이 코드 입력이어도 자리 안 남음)
const { test, expect, ui, e2e } = require('../../helpers/fixtures');
const { createRoomUi } = require('./roomHelpers');
const K = require('./_a01b-kick-kit');

const { U } = K;
// 방장 "뒤로" 확인 창 글 (frontend matching/constants/roomMessages.js DELETE_CONFIRM)
const DELETE_CONFIRM = '방을 삭제하면 모든 참가자가 나가게 됩니다.\n삭제하시겠습니까?';

/** 브라우저·폰 뒤로 가기 (판 화면 시험 a09-exit-confirm 과 같은 길) */
const browserBack = (page) => page.evaluate(() => window.history.back());

/** 사람 방장 방(게임 설정 화면 → 게임 만들기) + 봇 2 → 서버 방 */
async function hostWithBots(person, bots, { phone }) {
    const room = phone ? await K.createRoomOnPhone(person, { maxPlayers: 5 }) : await createRoomUi(person, { maxPlayers: 5 });
    const list = await K.joinBots(bots, 2, room.roomCode);
    await K.expectParty(person.page, 3);
    return { room, list };
}

/** 뒤로 가기 → 삭제 확인 창 → 취소: 주소·방·방장·인원 그대로 */
async function backThenCancel(person, room) {
    const page = person.page;
    const asked = ui.answerConfirm(page, { accept: false });
    await browserBack(page);
    expect(await asked, '뒤로 가기 확인 창 글').toBe(DELETE_CONFIRM);
    await expect(page).toHaveURL(/\/game-matching/);
    await K.expectParty(page, 3);
    const now = await e2e.roomOf(U(person));
    expect(now?.roomId, '취소면 방 그대로').toBe(room.roomId);
    expect(now?.hostUuid, '취소면 방장 그대로').toBe(U(person));
    expect(now?.players?.length, '취소면 인원 그대로').toBe(3);
}

/** 뒤로 가기 → 삭제 확인 창 → 확인: 방 목록으로, 방 없어짐 (봇도 방 없음) */
async function backThenDelete(person, list) {
    const page = person.page;
    const asked = ui.answerConfirm(page, { accept: true });
    await browserBack(page);
    expect(await asked).toBe(DELETE_CONFIRM);
    await expect(page).toHaveURL(/\/multiplay/, { timeout: 15_000 });
    await expect.poll(() => e2e.roomOf(U(person)), { message: '방장 방 자리' }).toBeNull();
    for (const bot of list) await expect.poll(() => e2e.roomOf(bot.uuid), { message: '봇 방 자리' }).toBeNull();
}

for (const plat of ['pc', 'mobile']) {
    const label = plat === 'pc' ? 'PC' : '폰';

    test(`A01-E-HBB-${plat}-1 ${label} 방장 + 봇 2 → 브라우저 뒤로 → 삭제 확인 창 취소(두 번) → 방·방장 그대로 → 다시 뒤로 확인 → 방 삭제·방 목록`, async ({ user, players, bots }) => {
        test.setTimeout(180_000);
        const person = plat === 'pc' ? user : await players.add({ mobile: true });
        const { room, list } = await hostWithBots(person, bots, { phone: plat === 'mobile' });

        await backThenCancel(person, room);
        await backThenCancel(person, room);
        await backThenDelete(person, list);
    });

    test(`A01-E-HBB-${plat}-2 ${label} 확인 창이 떠 있을 때 또 뒤로 가기 → 창 하나 그대로, 취소하면 닫히고 방 그대로`, async ({ user, players, bots }) => {
        test.setTimeout(180_000);
        const person = plat === 'pc' ? user : await players.add({ mobile: true });
        const page = person.page;
        const { room } = await hostWithBots(person, bots, { phone: plat === 'mobile' });

        await browserBack(page);
        const box = ui.confirmBox(page);
        await expect(box).toBeVisible();
        await browserBack(page);
        await browserBack(page);
        await expect(page).toHaveURL(/\/game-matching/);
        // 창은 하나 (양피지 창 칸 수)
        await expect(page.locator('[data-testid="parchment-confirm"]').or(page.getByRole('alertdialog', { name: '확인', exact: true }))).toHaveCount(1);
        await box.getByRole('button', { name: '취소', exact: true }).click();
        await expect(box).toBeHidden();
        await expect(page).toHaveURL(/\/game-matching/);
        const now = await e2e.roomOf(U(person));
        expect(now?.roomId).toBe(room.roomId);
        expect(now?.hostUuid).toBe(U(person));
        expect(now?.players?.length).toBe(3);
    });
}

// ── 손님 (2026-12-18 사용자 결정): 대기방 브라우저·폰 뒤로 가기 = 앱 안 «뒤로»처럼 확인 없이 방을 나가 방 목록(/multiplay)으로 ──
// 예전: 앞 화면(코드 입력 /roomInvite)으로만 가고 그 화면은 enter_lobby 를 안 보내 서버에 자리가 남음 → 방장 화면 인원 그대로
// 손님 입장은 코드 입력 화면(ui.joinRoomByCodeUi = /roomInvite → 참여하기)으로 해서 앞 화면이 코드 입력이 되게 함
for (const plat of ['pc', 'mobile']) {
    const label = plat === 'pc' ? 'PC' : '폰';

    test(`A01-E-GBB-${plat}-1 ${label} 손님(코드 입력 화면에서 들어옴) → 브라우저 뒤로 → 확인 없이 방 목록, 서버 자리 없음, 방장 화면 인원 바로 -1, 또 뒤로 → 코드 입력 화면(대기방 아님)`, async ({ user, players, bots }) => {
        test.setTimeout(180_000);
        // PC 방장(user) + 봇 1, 손님은 PC 또는 폰
        const room = await createRoomUi(user, { maxPlayers: 5 });
        await K.joinBots(bots, 1, room.roomCode);
        const guest = await players.add({ mobile: plat === 'mobile' });
        const page = guest.page;
        await ui.joinRoomByCodeUi(page, room.roomCode);
        await K.expectParty(user.page, 3);
        await expect.poll(async () => (await e2e.roomOf(U(guest)))?.roomId, { message: '손님 서버 자리' }).toBe(room.roomId);
        // 손님 대기방 화면이 실제로 그려진 뒤 뒤로 (주소만 바뀌고 화면 그리기 전 수십 ms 안에 누르면 뒤로 막기가 아직 없어 자리가 남음 — 따로 보고한 남은 문제)
        await K.expectParty(page, 3);

        // 브라우저 창·양피지 창 어느 쪽도 뜨면 안 됨
        const dialogs = [];
        page.on('dialog', (d) => { dialogs.push(d.message()); d.dismiss().catch(() => {}); });
        await browserBack(page);
        await expect(page).toHaveURL(/\/multiplay/, { timeout: 15_000 });
        await expect(ui.confirmBox(page)).toHaveCount(0);
        expect(dialogs, '손님 뒤로 가기에 뜬 창').toEqual([]);
        // 서버 자리 없음, 방장 화면에서 바로 빠짐 (끊김 15초 기다림 없이)
        await expect.poll(() => e2e.roomOf(U(guest)), { message: '손님 서버 자리', timeout: 5_000 }).toBeNull();
        await K.expectParty(user.page, 2, { timeout: 5_000 });
        expect((await e2e.roomOf(U(user)))?.players?.length, '서버 방 인원').toBe(2);

        // 또 뒤로 → 코드 입력 화면 (대기방 칸은 방 목록으로 바뀌어 유령 대기방 없음)
        await browserBack(page);
        await expect(page).toHaveURL(/\/roomInvite/, { timeout: 15_000 });
        await page.waitForTimeout(1_500);
        await expect(page).not.toHaveURL(/\/game-matching/);
        expect(await e2e.roomOf(U(guest)), '또 뒤로 뒤에도 자리 없음').toBeNull();
        await K.expectParty(user.page, 2);
        expect(dialogs).toEqual([]);
    });
}
