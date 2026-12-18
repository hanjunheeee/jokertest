'use strict';

// 대기방 브라우저 뒤로 가기 시험 (PC) — 손님은 브라우저 뒤로를 누르면 앱 안 «뒤로»처럼 방을 나가(leave_room) 방 목록으로 감(2026-12-18), 방장은 방 삭제 확인 창(2026-12-18) → 확인하면 방 없어지고 다시 방 만들기 됨
// 목록 A10-로비-입장-방어.md 번호 A10-E-037·038 (판 없음, 쓰는 동안 안 돌림)
// 손님은 방 목록으로 들어옴 (코드 입력 화면에서 들어온 손님은 room/a01-host-browser-back A01-E-GBB 가 봄 — 예전엔 거기로 돌아가 자리가 남았음)
const { test, expect, ui, e2e } = require('../../helpers/fixtures');
const { createRoomUi } = require('../room/roomHelpers');
const K = require('../ingame/_a09-simple-kit');

const ALREADY_IN_ROOM = '이미 참여 중인 방이 있습니다.';
// 방장 "뒤로"·뒤로 가기 확인 창 글 (frontend matching/constants/roomMessages.js DELETE_CONFIRM)
const DELETE_CONFIRM = '방을 삭제하면 모든 참가자가 나가게 됩니다.\n삭제하시겠습니까?';
const U = (x) => x.account?.uuid ?? x.uuid;

test('A10-E-037 PC 방장 혼자 대기방 → 브라우저 뒤로 → 방 삭제 확인 창 확인 → 방 없음(방 목록), 다시 방 만들기 됨 @smoke', async ({ user }) => {
    const page = user.page;
    // 게임 설정 화면 → 게임 만들기 → 대기방
    await createRoomUi(user, {});
    // 2026-12-18 사용자 결정: 방장 브라우저 뒤로 가기 = 앱 안 «뒤로»와 같은 방 삭제 확인 창 (room/a01-host-browser-back) → 확인하면 방 목록
    const asked = ui.answerConfirm(page, { accept: true });
    await page.evaluate(() => window.history.back());
    expect(await asked).toBe(DELETE_CONFIRM);
    await expect(page).toHaveURL(/\/multiplay/, { timeout: 15_000 });
    await expect.poll(() => e2e.roomOf(U(user)), { message: '내 대기방 자리' }).toBeNull();
    const said = [];
    page.on('dialog', (d) => { said.push(d.message()); d.accept().catch(() => {}); });
    await page.goto('/game-setup');
    await page.getByRole('button', { name: '게임 만들기' }).click();
    await expect(page).toHaveURL(/\/game-matching/, { timeout: 15_000 });
    expect(said).not.toContain(ALREADY_IN_ROOM);
    await expect.poll(async () => (await e2e.roomOf(U(user)))?.hostUuid, { message: '새 방 방장 = 나' }).toBe(U(user));
});

test('A10-E-038 PC 봇 방장 6명 공개 방 손님 → 브라우저 뒤로 → 방 명단 5명', async ({ user, bots }) => {
    const page = user.page;
    const [host, ...rest] = await bots.spawn(5);
    const room = await host.createRoom({ accessType: 'open', maxPlayers: 6 });
    for (const bot of rest) await bot.joinByCode(room.roomCode);
    // 방 목록 → 선택한 방 입장 → 대기방 (뒤로 가면 방 목록)
    await K.pickPublicRoom(page, `${host.nickname}의 방`);
    await K.enterPicked(page).click();
    await expect(page).toHaveURL(/\/game-matching/, { timeout: 15_000 });
    await expect.poll(async () => (await e2e.roomOf(host.uuid))?.players.length, { message: '들어간 뒤 명단' }).toBe(6);
    await page.goBack();
    await expect(page).toHaveURL(/\/multiplay/);
    await expect.poll(async () => (await e2e.roomOf(host.uuid))?.players.length, { message: '뒤로 간 뒤 명단' }).toBe(5);
    expect(await e2e.roomOf(U(user))).toBeNull();
});
