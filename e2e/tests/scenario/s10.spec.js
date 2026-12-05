'use strict';

// 시나리오 시험 10명 판 (S10-1~4): 사람 10명 모두 진짜 브라우저 창, PC 한 번·모바일 한 번
// 추천 구성 광2 의2 경2 마2 귀2, 목록·의도 근거: docs/시나리오_시험_2026-12-05.md
const { test, expect } = require('../../helpers/fixtures');
const K = require('./_kit');

const { U, nick } = K;
const PLATS = ['pc', 'mobile'];
const ROLES10 = ['CITIZEN', 'JOKER', 'JOKER', 'DOCTOR', 'DOCTOR', 'GUARD', 'GUARD', 'WITCH_HUNTER', 'WITCH_HUNTER', 'CITIZEN'];

for (const plat of PLATS) {
    test.describe(`10명 [${plat}]`, () => {
        let opened;
        test.beforeEach(() => { opened = []; });
        test.afterEach(async () => { await K.closeAll(opened); });

        test(`S10-1 [${plat}] 모든 직업 2명씩 한 판: 광대1 처형 → 밤에 의사 둘이 엇갈려 귀족 죽음·경비원 둘이 광대2 조사 → 광대2 처형 → 시민 승, 결과판 10명 @scenario`, async ({ browser }) => {
            test.setTimeout(720_000);
            const shot = K.camera(plat, 'S10-1');
            const ps = await K.openPlayers(browser, 10, plat, opened);
            const [H, J1, J2, D1, D2, G1, G2, W1, W2, N2] = ps;
            const t = await K.setupGame({ players: ps, capacity: 10, roles: K.rolesOf(ps, ROLES10), shot, revealOf: [H, J1, D1, G1, W1] });
            await K.expectComposition(t, { JOKER: 2, DOCTOR: 2, GUARD: 2, WITCH_HUNTER: 2, CITIZEN: 2 });
            await K.toVote(t, 1);
            await K.toTrial(t, J1, [H, D1, D2, G1, G2, W1, W2]);
            const e1 = await K.judge(t, { guilty: [H, D1, D2, G1, G2, W1, W2], notGuilty: [] }, { before: () => shot(J1.page, '재판1-광대1피고') });
            expect(e1.phase).toBe('NIGHT');
            const { turns, after } = await K.playNight(t, {
                JOKER: async () => { await K.nightActs([[J2, N2, 'JOKER']]); await shot(J2.page, '밤1-광대2암살'); },
                DOCTOR: () => K.nightActs([[D1, H, 'DOCTOR'], [D2, G1, 'DOCTOR']]),
                GUARD: async () => { await K.nightActs([[G1, J2, 'GUARD'], [G2, J2, 'GUARD']]); await shot(G2.page, '밤1-경비원둘이광대2조사'); },
            });
            expect(turns, '첫 밤엔 마녀사냥꾼 차례 없음').toEqual(['JOKER', 'DOCTOR', 'GUARD']);
            expect(after.players.find((p) => p.uuid === U(N2))?.alive, '의사 둘이 엇갈림 → 못 살림').toBe(false);
            await K.A.expectRoleResult(G1.page, nick(J2), 'JOKER');
            await shot(G1.page, '낮2-경비원1-광대2결과');
            await K.A.closeResult(G1.page);
            await K.A.expectRoleResult(G2.page, nick(J2), 'JOKER');
            await K.A.closeResult(G2.page);
            await K.toVote(t, 2);
            await K.toTrial(t, J2, [H, D1, D2, G1, G2, W1, W2]);
            const end = await K.judge(t, { guilty: [H, D1, D2, G1, G2, W1, W2], notGuilty: [] });
            expect(end.phase).toBe('ENDED');
            expect(end.winResult?.winner).toBe('CITIZEN');
            await K.expectResultScreen(H, { win: true, team: '시민 진영 승리' });
            for (const p of ps) await expect(H.page.getByText(nick(p), { exact: true }).first()).toBeVisible();
            await shot(H.page, '결과-10명결과판');
            await K.expectResultScreen(J2, { win: false, team: '시민 진영 승리' });
            await shot(J2.page, '결과-광대2');
        });

        test(`S10-2 [${plat}] 광1 의2 경2 마2 귀3: 판 끝 → 7명만 "대기방으로", 3명 "로비로" → 새 방은 정원이 안 차 시작 막힘 → 정원 7로 줄여 다음 판 @scenario`, async ({ browser }) => {
            test.setTimeout(720_000);
            const shot = K.camera(plat, 'S10-2');
            const ps = await K.openPlayers(browser, 10, plat, opened);
            const [H, J, D1, D2, G1, G2, W1, W2, N2, N3] = ps;
            const custom = { JOKER: 1, DOCTOR: 2, GUARD: 2, WITCH_HUNTER: 2 };
            const roles = K.rolesOf(ps, ['CITIZEN', 'JOKER', 'DOCTOR', 'DOCTOR', 'GUARD', 'GUARD', 'WITCH_HUNTER', 'WITCH_HUNTER', 'CITIZEN', 'CITIZEN']);
            const t = await K.setupGame({ players: ps, capacity: 10, custom, roles, shot, revealOf: [J] });
            await K.expectComposition(t, { JOKER: 1, DOCTOR: 2, GUARD: 2, WITCH_HUNTER: 2, CITIZEN: 3 });
            await K.toVote(t, 1);
            await K.toTrial(t, J, [H, D1, D2, G1, G2, W1, W2]);
            const end = await K.judge(t, { guilty: [H, D1, D2, G1, G2], notGuilty: [] });
            expect(end.winResult?.winner).toBe('CITIZEN');
            await Promise.all(ps.map((p) => K.atResult(p)));
            await shot(H.page, '결과-방장');
            // 방장 먼저 "대기방으로" → 새 방, 손님 6명도 "대기방으로", 3명은 "로비로"
            await K.H8.pressReturn(H.page);
            const back = [J, D1, D2, G1, G2, W1];
            await Promise.all(back.map((p) => K.H8.pressReturn(p.page)));
            for (const p of [W2, N2, N3]) await K.H8.leaveToLobby(p.page);
            await K.waitRoomCount(U(H), 7);
            const room = await K.e2e.roomOf(U(H));
            await K.expectStartBlocked(H, `정원 ${room.settings.maxPlayers}명이 모두 모여야 시작할 수 있습니다. (지금 7명)`);
            await shot(H.page, '새방-7명-시작막힘');
            await shot(J.page, '새방-손님화면');
            await K.R.openEditor(H.page);
            await K.R.fill(H.page, { maxPlayers: 7 });
            await K.R.selectTab(H.page, '일반');
            await K.expectRoleRows(H.page, 7, K.RECOMMENDED[7]);
            await shot(H.page, '새방-정원7-추천구성');
            await K.R.saveEditor(H.page);
            const seven = [H, ...back];
            await K.readyAll(seven);
            await K.waitAllReady(U(H), 7);
            await K.expectStartableAfterCapacityChange(H, shot);
            const roles2 = K.rolesOf(seven, ['CITIZEN', 'JOKER', 'DOCTOR', 'GUARD', 'WITCH_HUNTER', 'CITIZEN', 'CITIZEN']);
            const t2 = await K.startGame({ host: H, players: seven, roles: roles2 });
            await K.expectComposition(t2, { JOKER: 1, DOCTOR: 1, GUARD: 1, WITCH_HUNTER: 1, CITIZEN: 3 });
            // 다음 판은 J에게 광대를 줌 (roles2 두 번째 자리)
            await expect(J.page.getByRole('dialog', { name: '내 역할 보기' })).toContainText('광대');
            await shot(J.page, '다음판-역할확인');
        });

        test(`S10-3 [${plat}] 재판 피고가 최후의 변론 중 판을 나감 → 재판 취소, 처형 없이 밤 @scenario`, async ({ browser }) => {
            test.setTimeout(600_000);
            const shot = K.camera(plat, 'S10-3');
            const ps = await K.openPlayers(browser, 10, plat, opened);
            const [H, J1, J2, D1, D2, G1, G2, , , N2] = ps;
            const t = await K.setupGame({ players: ps, capacity: 10, roles: K.rolesOf(ps, ROLES10), shot, revealOf: [N2] });
            await K.toVote(t, 1);
            await K.toTrial(t, N2, [H, J1, J2, D1, D2, G1, G2]);
            await K.openTrial(N2);
            await shot(N2.page, '재판-피고화면');
            await K.openTrial(H);
            await K.tribunalVotes([[H, 'GUILTY']]);
            await K.leaveGame(N2, { duringTrial: true });
            await shot(N2.page, '나간피고-방목록');
            // 피고가 나가면 재판 취소, 처형 없이 밤 (03 2-5)
            const s = await K.waitState(t, (g) => g.phase === 'NIGHT', '재판 취소 → 밤');
            expect(s.players.find((p) => p.uuid === U(N2))?.alive, '나간 피고는 죽음 처리').toBe(false);
            expect(s.players.filter((p) => !p.alive).length).toBe(1);
            await K.calmDown(H);
            await shot(H.page, '재판취소-밤');
            await K.expectDead(H, N2);
            await shot(H.page, '나간피고-사망표시');
        });

        test(`S10-4 [${plat}] 10명 다 찬 방: 정원을 8로 줄이려 하면 막힘 → 마녀사냥꾼 0명으로 바꿔 귀족 4명으로 시작 @scenario`, async ({ browser }) => {
            test.setTimeout(480_000);
            const shot = K.camera(plat, 'S10-4');
            const ps = await K.openPlayers(browser, 10, plat, opened);
            const [host, ...guests] = ps;
            const room = await K.createRoom(host, { capacity: 10, shot });
            await K.joinAll(guests, room.roomCode);
            await K.waitRoomCount(U(host), 10);
            await K.readyAll(ps);
            await K.waitAllReady(U(host), 10);
            await shot(host.page, '대기방-10명');
            await K.R.openEditor(host.page);
            await K.R.fill(host.page, { maxPlayers: 8 });
            await host.page.getByRole('button', { name: '설정 저장', exact: true }).click();
            await expect(host.page.getByRole('alert').filter({ hasText: K.R.MSG.BELOW_OCCUPANCY(10) }).first()).toBeVisible({ timeout: 10_000 });
            await shot(host.page, '정원8-저장막힘');
            expect((await K.e2e.roomOf(U(host))).settings.maxPlayers, '서버 정원 그대로').toBe(10);
            await K.R.fill(host.page, { maxPlayers: 10 });
            await K.R.selectTab(host.page, '일반');
            await K.R.fill(host.page, { custom: { WITCH_HUNTER: 0 } });
            await K.expectRoleRows(host.page, 10, { JOKER: 2, DOCTOR: 2, GUARD: 2, WITCH_HUNTER: 0 });
            await shot(host.page, '마녀0-귀족4');
            await K.R.saveEditor(host.page);
            await expect.poll(async () => (await K.e2e.roomOf(U(host))).settings.roleCounts?.WITCH_HUNTER).toBe(0);
            await K.readyAll(ps);
            await K.waitAllReady(U(host), 10);
            await K.expectStartableAfterCapacityChange(host, shot, '구성바꾼뒤-시작가능');
            const roles = K.rolesOf(ps, ['CITIZEN', 'JOKER', 'JOKER', 'DOCTOR', 'DOCTOR', 'GUARD', 'GUARD', 'CITIZEN', 'CITIZEN', 'CITIZEN']);
            const t = await K.startGame({ host, players: ps, roles });
            await K.expectComposition(t, { JOKER: 2, DOCTOR: 2, GUARD: 2, CITIZEN: 4 });
            await expect(ps[9].page.getByRole('dialog', { name: '내 역할 보기' })).toContainText('귀족');
            await shot(ps[9].page, '역할확인-귀족');
        });
    });
}
