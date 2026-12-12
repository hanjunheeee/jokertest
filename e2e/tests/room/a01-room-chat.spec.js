'use strict';

// 대기방 채팅 브라우저 시험 — PC 방장·모바일 손님이 서로 말 주고받기(태그 글은 글자로), 남의 말 신고 → reports·report_chat_evidence에 남고 관리자 신고 상세에 "대기방" 증거·신고한 줄 표시
// 번호 A01-E-801~ (desktop 프로젝트, 모바일 손님은 모바일 창으로 따로 엶), 돌리기: npx playwright test tests/room/a01-room-chat.spec.js
const crypto = require('node:crypto');
const { test, expect, ui } = require('../../helpers/fixtures');
const { query } = require('../../helpers/db');
const { addBannedWords, removeBannedWords } = require('../../helpers/bannedWords');
const { createRoomUi } = require('./roomHelpers');
const k = require('../admin/_a14-kit');

const SEND = 'submit_room_chat_message';
const rand = () => crypto.randomBytes(3).toString('hex');

// 대기방 채팅 창 열기 (PC 클로즈업·모바일 시트 둘 다 "채팅 열기")
async function openChat(page) {
    await page.getByRole('button', { name: '채팅 열기' }).first().click();
    await expect(page.getByRole('textbox', { name: '채팅 입력' })).toBeVisible();
}
async function say(page, text) {
    await page.getByRole('textbox', { name: '채팅 입력' }).fill(text);
    await page.getByRole('button', { name: '채팅 보내기' }).click();
}
const chatLog = (page) => page.getByRole('log', { name: '채팅 내역' });

test('A01-E-801 PC 방장 + 모바일 손님 한 방: 서로 말이 보이고, 태그 글은 글자 그대로 (그림·스크립트 안 생김) @smoke', async ({ user, players }) => {
    const room = await createRoomUi(user, { maxPlayers: 6 });
    const guest = await players.add({ mobile: true });
    await ui.joinRoomByCodeUi(guest.page, room.roomCode);
    await openChat(user.page);
    await openChat(guest.page);

    const hello = `안녕 ${rand()} <img src=x onerror="window.__hacked=1">`;
    await say(user.page, hello);
    await expect(chatLog(guest.page)).toContainText(hello);
    await expect(chatLog(user.page)).toContainText(hello);
    const reply = `반가워 ${rand()}`;
    await say(guest.page, reply);
    await expect(chatLog(user.page)).toContainText(reply);

    for (const page of [user.page, guest.page]) {
        await expect(chatLog(page).locator('img[src="x"]')).toHaveCount(0);
        expect(await page.evaluate(() => window.__hacked ?? null)).toBeNull();
    }
    // 내 말엔 신고 단추 없음, 남의 말엔 있음
    await expect(user.page.getByRole('button', { name: `${user.account.nickname} 말 신고` })).toHaveCount(0);
    await expect(user.page.getByRole('button', { name: `${guest.account.nickname} 말 신고` })).toHaveCount(1);
});

test('A01-E-802 봇이 금지어 섞어 말함(남의 uuid·이름 실어 봄) → 사람이 그 줄 신고 → reports(대상=봇, game_id=방 id)·증거(원문·신고 줄 표시) → 관리자 상세 "대기방"·"신고한 말" / 방 밖 봇·도배는 거절', async ({ browser, user, bots }) => {
    const word = `욕${rand()}`;
    await addBannedWords([word]);
    try {
        const room = await createRoomUi(user, { maxPlayers: 6 });
        const [bot, outsider] = await bots.spawn(2);
        await bot.joinByCode(room.roomCode);
        await openChat(user.page);

        // 남의 uuid·이름을 실어도 서버는 소켓 계정으로 보냄
        const first = await bot.request(SEND, { roomId: room.roomId, text: `첫 말 ${rand()}`, senderUuid: user.account.uuid, nickname: '운영자' });
        expect(first?.ok, JSON.stringify(first)).toBe(true);
        expect(first.message.senderUuid).toBe(bot.uuid);
        expect(first.message.nickname).toBe(bot.nickname);
        // 0.5초 안 두 번째 → 도배 거절
        const flood = await bot.request(SEND, { roomId: room.roomId, text: '도배' });
        expect(flood?.code).toBe('RATE_LIMITED');
        // 방 밖 봇이 남의 방 id로 → 거절
        const outside = await outsider.request(SEND, { roomId: room.roomId, text: '밖에서 끼어들기' });
        expect(outside?.code).toBe('NOT_IN_ROOM');

        await new Promise((resolve) => setTimeout(resolve, 600));
        const badText = `너 ${word} 맞지 ${rand()}`;
        const bad = await bot.request(SEND, { roomId: room.roomId, text: badText });
        expect(bad?.ok, JSON.stringify(bad)).toBe(true);
        expect(bad.message.text).not.toContain(word);
        await expect(chatLog(user.page)).toContainText(first.message.text);
        await expect(chatLog(user.page)).toContainText(bad.message.text);
        await expect(chatLog(user.page)).not.toContainText(word);
        await expect(chatLog(user.page)).not.toContainText('밖에서 끼어들기');

        // 둘째 줄 신고 → 채팅 창 닫히고 신고 창
        await user.page.getByRole('button', { name: `${bot.nickname} 말 신고` }).nth(1).click();
        const dialog = user.page.getByRole('dialog', { name: '플레이어 신고' });
        await expect(dialog.getByTestId('report-target')).toHaveText(bot.nickname);
        await dialog.getByRole('radio', { name: '욕설' }).click();
        await dialog.getByRole('textbox', { name: '메모' }).fill('대기방 욕');
        await dialog.getByTestId('report-submit').click();
        await expect(dialog.getByTestId('report-message')).toContainText('접수');

        const rows = await query('SELECT id, target_id, game_id, reason_code, memo FROM reports WHERE reporter_id = ?', [user.account.uuid]);
        expect(rows).toHaveLength(1);
        expect(rows[0]).toMatchObject({ target_id: bot.uuid, game_id: room.roomId, reason_code: 'ABUSE', memo: '대기방 욕' });
        const [evidenceRow] = await query('SELECT messages FROM report_chat_evidence WHERE report_id = ?', [rows[0].id]);
        const messages = typeof evidenceRow.messages === 'string' ? JSON.parse(evidenceRow.messages) : evidenceRow.messages;
        expect(messages.map((m) => [m.channel, m.text, m.reported])).toEqual([
            ['ROOM', first.message.text, false],
            ['ROOM', badText, true],
        ]);

        // 같은 사람 또 신고 → 서버가 "이미" (화면은 신고됨)
        const again = await (async () => {
            await dialog.getByTestId('report-cancel').click();
            await openChat(user.page);
            return user.page.getByRole('button', { name: `${bot.nickname} 말 신고됨` });
        })();
        await expect(again).toHaveCount(2);
        await expect(again.first()).toBeDisabled();

        const w = await k.openAdmin(browser);
        try {
            await w.page.goto(`/reports/${rows[0].id}`);
            const evidence = w.page.getByRole('list', { name: '채팅 증거' });
            const reportedLine = evidence.getByRole('listitem').filter({ hasText: badText });
            await expect(reportedLine).toContainText('[대기방]');
            await expect(reportedLine).toContainText('신고한 말');
            await expect(evidence.getByRole('listitem').filter({ hasText: first.message.text })).not.toContainText('신고한 말');
        } finally {
            await w.close();
        }
    } finally {
        await removeBannedWords([word]);
    }
});
