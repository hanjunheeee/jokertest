'use strict';

// 시나리오 시험 7명 판 (S07-1~4): 사람 7명 모두 진짜 브라우저 창, PC 한 번·모바일 한 번
// 목록·의도 근거: docs/시나리오_시험_2026-12-05.md, 사진: reports/scenario-shots/<pc|mobile>/<번호>/
const { test, expect } = require('../../helpers/fixtures');
const K = require('./_kit');
const KK = require('../room/_a01b-kick-kit');

const { U, nick } = K;
const PLATS = ['pc', 'mobile'];

/** 정원 7 방에 7명 모두 들어와 준비 (시작은 안 함) → 서버 방 */
async function fullRoom(ps, shot) {
    const [host, ...guests] = ps;
    const room = await K.createRoom(host, { capacity: 7, shot });
    await K.joinAll(guests, room.roomCode);
    await K.waitRoomCount(U(host), 7);
    await K.readyAll(ps);
    await K.waitAllReady(U(host), 7);
    await expect(host.page.getByRole('button', { name: '게임시작' })).toBeEnabled({ timeout: 15_000 });
    return room;
}

for (const plat of PLATS) {
    test.describe(`7명 [${plat}]`, () => {
        let opened;
        test.beforeEach(() => { opened = []; });
        test.afterEach(async () => { await K.closeAll(opened); });

        test(`S07-1 [${plat}] 추천 구성: 투표 현황이 보이는 채로 광대 재판 → 최후의 변론 채팅 → 유죄 → 시민 승 @scenario`, async ({ browser }) => {
            test.setTimeout(420_000);
            const shot = K.camera(plat, 'S07-1');
            const ps = await K.openPlayers(browser, 7, plat, opened);
            const [N1, J, D, G, W, N2, N3] = ps;
            const roles = K.rolesOf(ps, ['CITIZEN', 'JOKER', 'DOCTOR', 'GUARD', 'WITCH_HUNTER', 'CITIZEN', 'CITIZEN']);
            const t = await K.setupGame({ players: ps, capacity: 7, roles, shot, revealOf: [W] });
            await K.expectComposition(t, { JOKER: 1, DOCTOR: 1, GUARD: 1, WITCH_HUNTER: 1, CITIZEN: 3 });
            await K.toVote(t, 1);
            await K.votes([[N1, J], [D, J], [G, J], [W, J], [N2, J]]);
            await K.expectVoteStatus(N1, { done: 5, total: 7, target: J, count: 5, shot, label: '투표현황-광대5표' });
            const s = await K.closeVote(t);
            expect(s.phase).toBe('TRIBUNAL');
            await K.openTrial(J);
            await shot(J.page, '재판-피고광대화면');
            await K.sayInTrial(J, '저는 억울한 귀족입니다');
            await K.expectTrialChat(N1, '저는 억울한 귀족입니다');
            await K.expectTrialChat(N3, '저는 억울한 귀족입니다');
            await shot(N1.page, '재판-최후의변론채팅');
            const end = await K.judge(t, { guilty: [N1, D, G, W], notGuilty: [N2] }, {
                before: async () => {
                    // 재판 유죄 수는 숨김 (결정 2026-11-16 C-002·2026-11-18 "재판 표 수는 그대로", 2026-12-12 66916afd: 재판 중 publicVoteReceiptCounts 안 실음)
                    // → 모바일 목록 표 그림은 낮 투표 때만 (frontend ingame/utils/rosterVoteReceipts.js), 재판 중엔 피고 줄에 유죄 표 그림이 없어야 함
                    if (plat === 'mobile') {
                        await K.T.openRoster(N3.page, { timeout: 15_000 });
                        const row = K.T.rosterRowOf(N3.page, nick(J));
                        await expect(row).toBeVisible();
                        await expect(row.locator('[data-roster-vote-receipts] img'), '재판 중 목록에 피고 유죄 표 그림 없음 (유죄 수 숨김)').toHaveCount(0);
                        await expect(N3.page.locator('[data-roster-vote-receipts]'), '재판 중 목록 어느 줄에도 표 그림 없음').toHaveCount(0);
                        await shot(N3.page, '재판중-목록-유죄표숨김');
                        await K.T.closeRoster(N3.page).catch(() => {});
                    } else {
                        await shot(N3.page, '재판중-유죄4무죄1');
                    }
                },
            });
            expect(end.phase, '광대 1명 처형 → 시민 승').toBe('ENDED');
            expect(end.winResult?.winner).toBe('CITIZEN');
            await K.expectResultScreen(N1, { win: true, team: '시민 진영 승리' });
            await shot(N1.page, '결과-시민승');
            await K.expectResultScreen(J, { win: false, team: '시민 진영 승리' });
            await shot(J.page, '결과-광대패');
        });

        test(`S07-2 [${plat}] 광1 의1 마2 귀3: 첫 밤엔 마녀사냥꾼 차례 없음 → 둘째 밤 산 사람은 못 고르고 죽은 귀족을 확인 → 직업 결과 @scenario`, async ({ browser }) => {
            test.setTimeout(480_000);
            const shot = K.camera(plat, 'S07-2');
            const ps = await K.openPlayers(browser, 7, plat, opened);
            const [N1, J, D, W1, W2, N2] = ps;
            const roles = K.rolesOf(ps, ['CITIZEN', 'JOKER', 'DOCTOR', 'WITCH_HUNTER', 'WITCH_HUNTER', 'CITIZEN', 'CITIZEN']);
            const t = await K.setupGame({ players: ps, capacity: 7, custom: { JOKER: 1, DOCTOR: 1, GUARD: 0, WITCH_HUNTER: 2 }, roles, shot, revealOf: [W1] });
            await K.expectComposition(t, { JOKER: 1, DOCTOR: 1, WITCH_HUNTER: 2, CITIZEN: 3 });
            await K.toVote(t, 1);
            await K.closeVote(t);
            const n1 = await K.playNight(t, {
                JOKER: () => K.nightActs([[J, N2, 'JOKER']]),
                DOCTOR: () => K.nightActs([[D, N1, 'DOCTOR']]),
            });
            expect(n1.turns, '첫 밤: 마녀사냥꾼 차례 없음 (04 2-1)').toEqual(['JOKER', 'DOCTOR']);
            expect(n1.after.players.find((p) => p.uuid === U(N2))?.alive).toBe(false);
            await K.toVote(t, 2);
            await K.closeVote(t);
            const n2 = await K.playNight(t, {
                WITCH_HUNTER: async () => {
                    // 산 사람은 고를 수 없음 (죽은 사람만)
                    const living = await K.A.menuItemState(W1.page, nick(N1), 'WITCH_HUNTER');
                    expect(living, '산 사람 확인 단추').not.toBe('있음');
                    await shot(W1.page, '밤2-마녀사냥꾼-산사람못고름');
                    if (plat === 'mobile') {
                        await K.T.openRoster(W1.page);
                        await shot(W1.page, '밤2-직업행동목록-죽은귀족줄');
                        await K.T.closeRoster(W1.page);
                    }
                    await K.nightActs([[W1, N2, 'WITCH_HUNTER']]);
                    await shot(W1.page, '밤2-죽은귀족확인');
                },
            });
            expect(n2.turns).toContain('WITCH_HUNTER');
            await K.A.expectRoleResult(W1.page, nick(N2), 'CITIZEN');
            await shot(W1.page, '낮3-확인결과-귀족');
        });

        // 2026-12 뜻 바꿈(사용자 결정): 방장 "뒤로" = 방 삭제 확인 창 (room A01-E-628) → 취소면 그대로
        // 방장 넘김은 방장 연결이 끊겨 15초 지나 빠질 때 일어남 (room A01-H-507과 같은 길: 탭 닫음)
        test(`S07-3 [${plat}] 7명 다 찬 대기방: 방장 "뒤로"는 방 삭제 확인 창(취소) → 방장 탭 닫음 15초 → 먼저 들어온 사람이 방장 → 6명이라 시작 막힘 → 정원 6으로 줄여 시작 @scenario`, async ({ browser }) => {
            test.setTimeout(360_000);
            const shot = K.camera(plat, 'S07-3');
            const ps = await K.openPlayers(browser, 7, plat, opened);
            const [oldHost, newHost, ...rest] = ps;
            await fullRoom(ps, shot);
            await shot(oldHost.page, '대기방-7명다참');
            await K.hostBackAsksDelete(oldHost, { accept: false });
            await shot(oldHost.page, '방장뒤로-삭제확인창-취소뒤-그대로');
            await K.waitRoomCount(U(newHost), 7);
            await K.dropFromWaitingRoom(oldHost, { other: newHost });
            await expect.poll(async () => (await K.e2e.roomOf(U(newHost)))?.hostUuid, { message: '새 방장' }).toBe(U(newHost));
            await expect(newHost.page.getByRole('button', { name: '게임시작' })).toBeVisible({ timeout: 15_000 });
            await K.expectStartBlocked(newHost, '정원 7명이 모두 모여야 시작할 수 있습니다. (지금 6명)');
            await shot(newHost.page, '새방장-시작막힘');
            await K.R.openEditor(newHost.page);
            await K.R.fill(newHost.page, { maxPlayers: 6 });
            await K.R.selectTab(newHost.page, '일반');
            await K.expectRoleRows(newHost.page, 6, K.RECOMMENDED[6]);
            await shot(newHost.page, '새방장-정원6-추천구성');
            await K.R.saveEditor(newHost.page);
            const players = [newHost, ...rest];
            await K.readyAll(players);
            await K.waitAllReady(U(newHost), 6);
            await K.expectStartableAfterCapacityChange(newHost, shot);
            const roles = K.rolesOf(players, ['CITIZEN', 'JOKER', 'DOCTOR', 'GUARD', 'CITIZEN', 'CITIZEN']);
            const t = await K.startGame({ host: newHost, players, roles });
            await K.expectComposition(t, { JOKER: 1, DOCTOR: 1, GUARD: 1, CITIZEN: 3 });
            await expect(rest[2].page.getByRole('dialog', { name: '내 역할 보기' })).toContainText('경비원');
            await shot(rest[2].page, '역할확인-경비원');
        });

        test(`S07-4 [${plat}] 다 찬 방에서 한 명 추방 → 6명이라 시작 막힘 → 쫓겨난 사람이 코드로 다시 들어옴 → 시작 @scenario`, async ({ browser }) => {
            test.setTimeout(360_000);
            const shot = K.camera(plat, 'S07-4');
            const ps = await K.openPlayers(browser, 7, plat, opened);
            const host = ps[0];
            const out = ps[6];
            const room = await fullRoom(ps, shot);
            await KK.kickUi(host.page, out);
            await expect(out.page).toHaveURL(/\/multiplay/, { timeout: 15_000 });
            await shot(out.page, '쫓겨난사람-방목록');
            await K.expectStartBlocked(host, '정원 7명이 모두 모여야 시작할 수 있습니다. (지금 6명)');
            await shot(host.page, '추방뒤-시작막힘');
            // 한 번 쫓겨난 사람은 다시 들어올 수 있음 (3번째부터 막힘, 01 2장)
            await K.ui.joinRoomByCodeUi(out.page, room.roomCode);
            await K.waitRoomCount(U(host), 7);
            await K.readyAll([out]);
            await K.waitAllReady(U(host), 7);
            await expect(host.page.getByRole('button', { name: '게임시작' })).toBeEnabled({ timeout: 15_000 });
            await shot(host.page, '다시7명-시작가능');
            const roles = K.rolesOf(ps, ['CITIZEN', 'JOKER', 'DOCTOR', 'GUARD', 'WITCH_HUNTER', 'CITIZEN', 'CITIZEN']);
            const t = await K.startGame({ host, players: ps, roles });
            await K.expectComposition(t, { JOKER: 1, DOCTOR: 1, GUARD: 1, WITCH_HUNTER: 1, CITIZEN: 3 });
            await expect(out.page.getByRole('dialog', { name: '내 역할 보기' })).toContainText('귀족');
            await shot(out.page, '다시들어온사람-역할확인');
        });
    });
}
