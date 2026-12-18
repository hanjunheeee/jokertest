'use strict';

// 모바일 화면 키보드 브라우저 시험 — 키보드가 올라와도 치는 칸·보내기·닫기가 보이는 칸 안, 내리면 표시·광고 줄·창 자리가 그대로
// 안드로이드식(창 높이 줄임)·iOS식(visualViewport만 줄임) 흉내는 helpers/keyboard.js — 진짜 폰 키보드가 아니라 사파리 자체 끌어올림 등은 못 봄
// 목록 A18 A18-E-023~039 (쓰는 동안 안 돌림: npx playwright test --list tests/mobile/a18-keyboard.spec.js)
const { test, expect, ui } = require('../../helpers/fixtures');
const kb = require('../../helpers/keyboard');
const J = require('../room/_a01b-join-kit');
const m = require('./_talk');

// 화면 크기와 그때 키보드 높이 (가로는 키보드가 낮음)
const TALL = { size: { width: 375, height: 812 }, keyboard: 320 };
const LOW = { size: { width: 375, height: 568 }, keyboard: 260 };
const TINY = { size: { width: 375, height: 500 }, keyboard: 220 };
const LAND = { size: { width: 812, height: 375 }, keyboard: 190 };

const adBanner = (page) => page.locator('.mobile-ad-banner');

// 요소들 자리 (소수점 반올림) — 키보드를 내린 뒤 처음과 같은지 비교용
async function boxes(locators) {
    return Promise.all(locators.map(async (l) => {
        const b = await l.boundingBox();
        return b && [b.x, b.y, b.width, b.height].map(Math.round);
    }));
}

// 창이 열리는 움직임이 끝난 뒤 자리 (0.15초 사이 두 번 같을 때까지)
async function settledBoxes(page, locators) {
    let last = await boxes(locators);
    for (let i = 0; i < 20; i += 1) {
        await page.waitForTimeout(150);
        const now = await boxes(locators);
        if (JSON.stringify(now) === JSON.stringify(last)) return now;
        last = now;
    }
    return last;
}

// 키보드 표시가 붙을/떨어질 때까지
const expectMark = (page, kind) => expect.poll(() => kb.keyboardMark(page)).toBe(kind);

// 창 움직임·굴림이 끝날 때까지 기다리며 보이는 칸 안인지
const expectVisible = (...locators) => expect(() => kb.expectInsideVisible(...locators)).toPass({ timeout: 5000 });

// 굴림 칸 안 단추를 굴려서 닿는지 (사람이 손으로 내리는 것 대신)
async function expectReachable(button) {
    await button.scrollIntoViewIfNeeded();
    await expectVisible(button);
}

/** 크기 맞추고 iOS식 흉내 준비 → page.goto 전에 */
async function prepare(page, { size }) {
    await kb.installFakeKeyboard(page);
    await kb.resize(page, size);
}

async function openRoomCode(page) {
    await page.goto('/roomInvite');
    return {
        field: page.getByRole('textbox', { name: '방 코드 6자리' }),
        join: page.getByRole('button', { name: '참여하기' }),
    };
}

/** 봇 방에 코드로 들어가 대기방 채팅 시트 열기 → 시트 칸들 (+ 방장 봇·방) */
async function openRoomChat(page, bots) {
    const { code, host, room } = await J.botRoom(bots, { max: 6, count: 1 });
    await ui.joinRoomByCodeUi(page, code);
    await page.getByRole('button', { name: '채팅 열기' }).click();
    const sheet = page.getByTestId('matching-chat-sheet');
    await expect(sheet).toBeVisible();
    return {
        host,
        room,
        sheet,
        field: sheet.getByRole('textbox', { name: '채팅 입력' }),
        send: sheet.getByRole('button', { name: '채팅 보내기' }),
        close: sheet.getByRole('button', { name: '채팅 닫기' }),
        list: sheet.locator('[data-matching-talk-list]'),
        composer: sheet.locator('[data-chat-composer]'),
    };
}

async function openCoupon(page) {
    await page.goto('/store');
    await ui.skipIntro(page);
    await page.getByRole('button', { name: '쿠폰', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: '쿠폰 입력' });
    await expect(dialog).toBeVisible();
    return {
        dialog,
        field: dialog.getByRole('textbox', { name: '쿠폰 코드' }),
        use: dialog.getByRole('button', { name: '사용하기' }),
        close: dialog.getByRole('button', { name: '닫기' }),
    };
}

// 채팅 목록이 키보드 동안 납작하게 접히지 않음 (틀만 남고 글이 안 보이면 안 됨)
async function expectListOpen(list, min) {
    const box = await list.boundingBox();
    expect(box.height, '채팅 목록 높이').toBeGreaterThan(min);
}

test.describe('A18 모바일 키보드', () => {
    test('A18-E-023 로그인 낮은 화면(375×568) 안드로이드식 키보드 → 비번 칸이 키보드 위, 로그인 단추는 굴려서 닿음, 내리면 표시 없음', async ({ page }) => {
        await prepare(page, LOW);
        await page.goto('/login');
        const field = page.getByPlaceholder('비밀번호를 입력하세요', { exact: true });
        await field.focus();
        await kb.androidUp(page, { height: LOW.keyboard });
        await expectMark(page, 'shrink');
        await expectVisible(field);
        await expectReachable(page.getByRole('button', { name: '로그인', exact: true }));
        await kb.androidDown(page);
        await expectMark(page, null);
    });

    test('A18-E-024 가입 맨 아래 글 칸(닉네임) 낮은 화면 안드로이드식 → 칸이 키보드 위, 가입 단추는 굴려서 닿음', async ({ page }) => {
        await prepare(page, LOW);
        await page.goto('/login');
        await page.getByRole('button', { name: '회원가입', exact: true }).click();
        const field = page.getByPlaceholder(/사용할 닉네임/);
        await field.focus();
        await kb.androidUp(page, { height: LOW.keyboard });
        await expectVisible(field);
        await expectReachable(page.getByRole('button', { name: '회원가입', exact: true }));
        await kb.androidDown(page);
        await expectMark(page, null);
    });

    test('A18-E-025 방 코드 안드로이드식 → 코드 칸·참여하기가 키보드 위 + 광고 줄 접힘, 내리면 광고 줄 자리·높이 그대로 / iOS식은 광고 줄 안 건드림', async ({ user }) => {
        const page = user.page;
        await prepare(page, TALL);
        const { field, join } = await openRoomCode(page);
        await expect(adBanner(page)).toBeVisible();
        await field.focus();
        // 굴림 자리는 칸을 보이게 옮긴 대로 남음 (폰도 같음) → 화면 틀의 광고 줄만 비교
        const calm = await settledBoxes(page, [adBanner(page)]);

        await kb.androidUp(page, { height: TALL.keyboard });
        await expectMark(page, 'shrink');
        await expectVisible(field, join);
        await expect.poll(async () => (await adBanner(page).boundingBox())?.height ?? 0, { message: '광고 줄 접힘' }).toBe(0);
        await kb.androidDown(page);
        await expectMark(page, null);
        expect(await boxes([adBanner(page)])).toEqual(calm);

        // iOS: 광고 줄은 키보드 밑에 숨어 있음 → 접지 않음 (접으면 키보드 밑에서 화면이 들썩임)
        await kb.iosUp(page, { height: TALL.keyboard, pan: 'auto' });
        await expectMark(page, 'cover');
        await expectVisible(field);
        expect(await boxes([adBanner(page)])).toEqual(calm);
        await kb.iosDown(page);
        await expectMark(page, null);
    });

    test('A18-E-026 대기방 채팅 시트 iOS식 (세로·낮은 화면, 사파리 밀림 있음·없음) → 입력 칸·보내기·닫기 보임, 목록 안 접힘, 내리면 시트 자리 그대로', async ({ user, bots }) => {
        const page = user.page;
        await prepare(page, TALL);
        const s = await openRoomChat(page, bots);
        for (const screen of [TALL, LOW]) {
            // 크기 바꾸기는 초점 없이 (초점 둔 채 높이만 줄면 안드로이드 키보드로 봄)
            await page.evaluate(() => document.activeElement?.blur());
            await kb.resize(page, screen.size);
            await s.field.focus();
            const calm = await settledBoxes(page, [s.sheet, s.composer, s.close]);
            for (const pan of [0, 'auto', 100]) {
                await kb.iosUp(page, { height: screen.keyboard, pan });
                await expectMark(page, 'cover');
                await expectVisible(s.field, s.send, s.close);
                await expectListOpen(s.list, 120);
                await kb.iosDown(page);
                await expectMark(page, null);
                // 시트·입력 줄이 두 번 비키던 것(남은 올림 값) 없이 처음 자리로
                await expect.poll(() => boxes([s.sheet, s.composer, s.close])).toEqual(calm);
            }
        }
    });

    test('A18-E-027 대기방 채팅 시트 가로(812×375) 안드로이드식 → 입력 칸·보내기·닫기 보임, 내리면 시트 자리 그대로', async ({ user, bots }) => {
        const page = user.page;
        await prepare(page, LAND);
        const s = await openRoomChat(page, bots);
        await s.field.focus();
        const calm = await settledBoxes(page, [s.sheet, s.composer, s.close]);
        await kb.androidUp(page, { height: LAND.keyboard });
        await expectMark(page, 'shrink');
        await expectVisible(s.field, s.send, s.close);
        await expectListOpen(s.list, 40);
        await kb.androidDown(page);
        await expectMark(page, null);
        // 입력 줄은 열릴 때 움직임 중에 잰 올림 값이 화면이 바뀔 때 다시 재져 자리가 달라질 수 있음 (고치기 전에도 같음) → 틀·닫기 자리 + 입력 줄 보임만
        await expect.poll(() => boxes([s.sheet, s.close])).toEqual([calm[0], calm[2]]);
        await expectVisible(s.field, s.send);
    });

    test('A18-E-028 쿠폰 창 낮은 화면 iOS식 → 코드 칸·사용하기·닫기가 키보드 위, 내리면 창 자리 그대로', async ({ user }) => {
        const page = user.page;
        await prepare(page, LOW);
        const c = await openCoupon(page);
        await c.field.focus();
        const calm = await settledBoxes(page, [c.dialog, c.use]);
        await kb.iosUp(page, { height: LOW.keyboard });
        await expectMark(page, 'cover');
        await expectVisible(c.field, c.use, c.close);
        await kb.iosDown(page);
        await expectMark(page, null);
        expect(await boxes([c.dialog, c.use])).toEqual(calm);
    });

    test('A18-E-029 고객센터 문의 창 iOS식 → 내용 칸·닫기가 키보드 위, 보내기는 창 안에서 굴려 닿음, 내리면 창 자리 그대로', async ({ user }) => {
        const page = user.page;
        await prepare(page, TALL);
        await ui.gotoLobby(page);
        await page.getByRole('navigation', { name: '로비 메뉴' }).getByRole('button', { name: '고객센터' }).click();
        await page.getByTestId('inquiry-tab-form').click();
        const dialog = page.getByTestId('inquiry-window');
        const field = page.getByTestId('inquiry-body');
        const close = dialog.getByRole('button', { name: /닫기/ });
        await field.focus();
        const calm = await settledBoxes(page, [dialog]);
        await kb.iosUp(page, { height: TALL.keyboard });
        await expectMark(page, 'cover');
        await expectVisible(field, close);
        await expectReachable(page.getByTestId('inquiry-submit'));
        await kb.iosDown(page);
        await expectMark(page, null);
        expect(await boxes([dialog])).toEqual(calm);
    });

    test('A18-E-030 대기방 채팅 남의 말 신고 → 신고 메모 칸 iOS식 → 메모·신고·닫기가 키보드 위', async ({ user, bots }) => {
        const page = user.page;
        await prepare(page, TALL);
        const s = await openRoomChat(page, bots);
        await s.host.request('submit_room_chat_message', { roomId: s.room.roomId, text: '신고할 말' });
        await s.sheet.getByTestId('chat-report-button').first().click();
        const dialog = page.getByTestId('report-sheet');
        await expect(dialog).toBeVisible();
        const memo = dialog.getByRole('textbox');
        await memo.focus();
        await kb.iosUp(page, { height: TALL.keyboard });
        await expectMark(page, 'cover');
        await expectVisible(memo, dialog.getByTestId('report-submit'), dialog.getByRole('button', { name: /닫기/ }));
        await kb.iosDown(page);
        await expectMark(page, null);
    });

    test('A18-E-031 계정 관리 맨 아래 탈퇴 칸 안드로이드식 → 칸이 키보드 위, 탈퇴 단추는 굴려서 닿음', async ({ user }) => {
        const page = user.page;
        await prepare(page, TALL);
        await page.goto('/account');
        await ui.skipIntro(page);
        await expect(page.getByText(/지금 이메일: .+@/)).toBeVisible();
        const withdraw = page.locator('section').filter({ has: page.getByRole('heading', { name: '회원 탈퇴', exact: true }) });
        const field = withdraw.locator('input').last();
        await field.focus();
        await kb.androidUp(page, { height: TALL.keyboard });
        await expectMark(page, 'shrink');
        await expectVisible(field);
        await expectReachable(withdraw.getByRole('button').last());
        await kb.androidDown(page);
        await expectMark(page, null);
    });

    test('A18-E-032 키보드 없이 초점만(하드웨어 키보드·PC) → 표시 없음, 광고 줄·쿠폰 창·입력 줄 자리가 초점 전과 같음', async ({ user, bots }) => {
        const page = user.page;
        await prepare(page, TALL);
        const c = await openCoupon(page);
        await page.evaluate(() => document.activeElement?.blur());
        const before = await settledBoxes(page, [c.dialog, c.use, adBanner(page)]);
        await c.field.focus();
        await page.keyboard.type('WELCOME');
        expect(await kb.keyboardMark(page)).toBeNull();
        expect(await boxes([c.dialog, c.use, adBanner(page)])).toEqual(before);
        await c.close.click();

        const s = await openRoomChat(page, bots);
        const sheetBefore = await settledBoxes(page, [s.sheet, s.composer, adBanner(page)]);
        await s.field.focus();
        expect(await kb.keyboardMark(page)).toBeNull();
        expect(await boxes([s.sheet, s.composer, adBanner(page)])).toEqual(sheetBefore);
    });

    test('A18-E-033 채팅 시트에서 키보드를 빠르게 25번 올렸다 내림(안드로이드·iOS 섞음) → 끝나면 표시·광고 줄·시트·입력 줄이 처음 그대로', async ({ user, bots }) => {
        const page = user.page;
        await prepare(page, TALL);
        const s = await openRoomChat(page, bots);
        await s.field.focus();
        const calm = await settledBoxes(page, [s.sheet, s.composer, s.close, adBanner(page)]);
        for (let i = 0; i < 25; i += 1) {
            if (i % 2) await kb.androidUp(page, { height: 250 + i * 3 });
            else await kb.iosUp(page, { height: 280 + i * 2, pan: i % 4 ? 0 : 'auto' });
            // 기다리지 않고 바로 내림 (키보드가 다 올라오기 전에 내리는 사람)
            await kb.androidDown(page);
            await kb.iosDown(page);
        }
        await expectMark(page, null);
        await expect.poll(() => boxes([s.sheet, s.composer, s.close, adBanner(page)])).toEqual(calm);
        const leftover = await page.evaluate(() => ['--keyboard-inset', '--keyboard-top'].map((n) => document.documentElement.style.getPropertyValue(n)));
        expect(leftover).toEqual(['', '']);
    });

    test('A18-E-034 키보드 올린 채 가로로 돌림(iOS식) → 가로 키보드에서도 입력 칸·보내기·닫기 보임, 내리면 표시 없음', async ({ user, bots }) => {
        const page = user.page;
        await prepare(page, TALL);
        const s = await openRoomChat(page, bots);
        await s.field.focus();
        await kb.iosUp(page, { height: TALL.keyboard });
        await expectVisible(s.field, s.send, s.close);
        // 돌리는 동안 키보드는 그대로 → 돌린 뒤 가로 키보드 높이로
        await kb.resize(page, LAND.size);
        await kb.iosUp(page, { height: LAND.keyboard });
        await expectMark(page, 'cover');
        await expectVisible(s.field, s.send, s.close);
        await kb.iosDown(page);
        await expectMark(page, null);
    });

    test('A18-E-035 방 코드 치고 키보드 올린 채 Enter로 대기방 이동(초점 칸이 사라짐) → 새 화면에 표시가 안 남고 광고 줄이 원래 높이', async ({ user, bots }) => {
        const page = user.page;
        await prepare(page, TALL);
        const { code } = await J.botRoom(bots, { max: 6, count: 1 });
        const { field } = await openRoomCode(page);
        const adHeight = (await adBanner(page).boundingBox()).height;
        await field.focus();
        await kb.androidUp(page, { height: TALL.keyboard });
        await expectMark(page, 'shrink');
        await page.keyboard.type(code);
        await page.keyboard.press('Enter');
        await expect(page).toHaveURL(/\/game-matching/);
        // 키보드가 아직 안 내려간 순간에도 지난 화면 표시가 남지 않음
        await expectMark(page, null);
        await expect.poll(async () => (await adBanner(page).boundingBox())?.height).toBe(adHeight);
        await kb.androidDown(page);
        await expectMark(page, null);
    });

    test('A18-E-036 키보드 올린 채 쿠폰 창 닫기 → 창이 사라지고 표시 없음, 상점 광고 줄 그대로', async ({ user }) => {
        const page = user.page;
        await prepare(page, LOW);
        const c = await openCoupon(page);
        const adBefore = await settledBoxes(page, [adBanner(page)]);
        await c.field.focus();
        await kb.androidUp(page, { height: LOW.keyboard });
        await expectMark(page, 'shrink');
        await c.close.click();
        await expect(c.dialog).toBeHidden();
        await expectMark(page, null);
        await kb.androidDown(page);
        expect(await boxes([adBanner(page)])).toEqual(adBefore);
    });

    test('A18-E-037 아주 낮은 화면(375×500) 안드로이드식(보이는 높이 280) → 쿠폰 창·채팅 시트 칸·단추·닫기 다 보임', async ({ user, bots }) => {
        const page = user.page;
        await prepare(page, TINY);
        const c = await openCoupon(page);
        await c.field.focus();
        await kb.androidUp(page, { height: TINY.keyboard });
        await expectVisible(c.field, c.use, c.close);
        await kb.androidDown(page);
        await c.close.click();

        const s = await openRoomChat(page, bots);
        await s.field.focus();
        await kb.androidUp(page, { height: TINY.keyboard });
        await expectVisible(s.field, s.send, s.close);
        await expectListOpen(s.list, 60);
        await kb.androidDown(page);
        await expectMark(page, null);
    });

    test('A18-E-038 인게임 판 채팅 입력 줄 (원래 있던 처리 그대로): iOS식·안드로이드식 키보드에서 입력 칸·보내기 보임, 내리면 표시 없음 @game', async ({ user, table }) => {
        test.setTimeout(180_000);
        const page = user.page;
        await prepare(page, TALL);
        await ui.gotoLobby(page);
        await m.startTalkGame(table, [user], { bots: 4 });
        const field = m.talk.input(page);
        const send = m.talk.send(page);
        // 연출 창을 닫아 가며 입력 줄이 잠금(inert) 풀릴 때까지
        await expect(async () => {
            await m.clearOverlays(page);
            expect(await field.evaluate((el) => !el.disabled && !el.closest('[inert]'), null, { timeout: 1000 })).toBe(true);
        }).toPass({ timeout: 40_000 });
        await field.focus();
        await kb.iosUp(page, { height: TALL.keyboard });
        await expectMark(page, 'cover');
        await expectVisible(field, send);
        await kb.iosDown(page);
        await expectMark(page, null);
        await field.focus();
        await kb.androidUp(page, { height: TALL.keyboard });
        await expectMark(page, 'shrink');
        await expectVisible(field, send);
        await kb.androidDown(page);
        await expectMark(page, null);
    });

    test('A18-E-039 가로 판 화면(812×375) 채팅 입력 줄: iOS식 키보드면 입력 줄 아래 끝이 키보드 바로 위(두 번 올려 화면 위로 나가지 않음), 안드로이드식도 보임, 내리면 제자리 @game', async ({ user, table }) => {
        test.setTimeout(180_000);
        const page = user.page;
        await prepare(page, TALL);
        await ui.gotoLobby(page);
        await m.startTalkGame(table, [user], { bots: 4 });
        const field = m.talk.input(page);
        const send = m.talk.send(page);
        await expect(async () => {
            await m.clearOverlays(page);
            expect(await field.evaluate((el) => !el.disabled && !el.closest('[inert]'), null, { timeout: 1000 })).toBe(true);
        }).toPass({ timeout: 40_000 });
        await kb.resize(page, LAND.size);
        // 가로는 넓은 배치: 입력 줄이 채팅 칸(aside) 안
        const bar = page.getByRole('complementary', { name: '채팅' }).locator('[data-chat-composer]');
        await expect(bar).toBeVisible();
        const before = await settledBoxes(page, [bar]);
        await field.focus();
        await kb.iosUp(page, { height: LAND.keyboard });
        await expectMark(page, 'cover');
        await expectVisible(field, send);
        // 입력 줄 아래 끝(반올림) = 보이는 칸 아래 끝 375 - 190 = 185 (예전엔 두 번 올려 -24~51 자리, 화면 위로 나감)
        await expect.poll(async () => { const b = await bar.boundingBox(); return Math.round(b.y + b.height); }).toBe(LAND.size.height - LAND.keyboard);
        await kb.iosDown(page);
        await expectMark(page, null);
        expect(await settledBoxes(page, [bar])).toEqual(before);
        await field.focus();
        await kb.androidUp(page, { height: LAND.keyboard });
        await expectMark(page, 'shrink');
        await expectVisible(field, send);
        await kb.androidDown(page);
        await expectMark(page, null);
    });
});
