'use strict';

// 시나리오 시험 8명 판 (S08-1~4): 사람 8명 모두 진짜 브라우저 창, PC 한 번·모바일 한 번
// 추천 구성 광2 의2 경1 마1 귀2, 목록·의도 근거: docs/시나리오_시험_2026-12-05.md
const { test, expect } = require('../../helpers/fixtures');
const K = require('./_kit');

const { U, nick } = K;
const PLATS = ['pc', 'mobile'];
const ROLES8 = ['CITIZEN', 'JOKER', 'JOKER', 'DOCTOR', 'DOCTOR', 'GUARD', 'WITCH_HUNTER', 'CITIZEN'];

async function seat8(browser, plat, opened, id, revealOf = (ps) => [ps[1]]) {
    const shot = K.camera(plat, id);
    const ps = await K.openPlayers(browser, 8, plat, opened);
    const roles = K.rolesOf(ps, ROLES8);
    const t = await K.setupGame({ players: ps, capacity: 8, roles, shot, revealOf: revealOf(ps) });
    await K.expectComposition(t, { JOKER: 2, DOCTOR: 2, GUARD: 1, WITCH_HUNTER: 1, CITIZEN: 2 });
    return { shot, ps, t };
}

for (const plat of PLATS) {
    test.describe(`8명 [${plat}]`, () => {
        let opened;
        test.beforeEach(() => { opened = []; });
        test.afterEach(async () => { await K.closeAll(opened); });

        test(`S08-1 [${plat}] 광대 둘이 같은 귀족을, 의사 둘이 같은 귀족을 → 살림 → 모두 "아무 일도", 광대에게만 암살 실패 @scenario`, async ({ browser }) => {
            test.setTimeout(420_000);
            const { shot, ps, t } = await seat8(browser, plat, opened, 'S08-1', (p) => [p[1], p[3]]);
            const [H, J1, J2, D1, D2, , , N2] = ps;
            await K.toVote(t, 1);
            await K.closeVote(t);
            const { turns, after } = await K.playNight(t, {
                JOKER: async () => { await K.nightActs([[J1, N2, 'JOKER'], [J2, N2, 'JOKER']]); await shot(J2.page, '밤-광대둘이같은대상'); },
                DOCTOR: async () => { await K.nightActs([[D1, N2, 'DOCTOR'], [D2, N2, 'DOCTOR']]); await shot(D1.page, '밤-의사둘이같은대상'); },
            });
            expect(turns, '첫 밤 차례 (마녀사냥꾼 없음)').toEqual(['JOKER', 'DOCTOR', 'GUARD']);
            expect(after.players.every((p) => p.alive), '의사 둘이 같은 사람을 지키면 살림').toBe(true);
            await K.expectQuietDawn(H);
            await shot(H.page, '낮2-아무일도없음');
            await K.expectQuietDawn(N2);
            await shot(N2.page, '낮2-살아난귀족');
            await K.expectQuietDawn(J1);
            await K.A.expectResult(J1.page, [K.A.ASSASSIN_FAILED_TEXT]);
            await shot(J1.page, '낮2-광대-암살실패');
        });

        test(`S08-2 [${plat}] 의사 둘이 서로 다른 사람을 지킴 → 못 살림 → 귀족 죽음, 경비원은 광대를 조사해 "광대" 결과 @scenario`, async ({ browser }) => {
            test.setTimeout(420_000);
            const { shot, ps, t } = await seat8(browser, plat, opened, 'S08-2', (p) => [p[5]]);
            const [H, J1, J2, D1, D2, G, , N2] = ps;
            await K.toVote(t, 1);
            await K.closeVote(t);
            const { after } = await K.playNight(t, {
                JOKER: () => K.nightActs([[J1, N2, 'JOKER'], [J2, N2, 'JOKER']]),
                DOCTOR: async () => { await K.nightActs([[D1, N2, 'DOCTOR'], [D2, H, 'DOCTOR']]); await shot(D2.page, '밤-의사2는다른사람'); },
                GUARD: async () => { await K.nightActs([[G, J1, 'GUARD']]); await shot(G.page, '밤-경비원이광대조사'); },
            });
            expect(after.players.find((p) => p.uuid === U(N2))?.alive, '의사 둘이 다르게 고르면 못 살림 (04 3장)').toBe(false);
            await K.A.expectRoleResult(G.page, nick(J1), 'JOKER');
            await shot(G.page, '낮2-조사결과-광대');
            await K.A.closeResult(G.page);
            await K.expectDead(H, N2);
            await shot(H.page, '낮2-귀족사망');
            await K.keepWatching(N2, shot, '낮2-죽은귀족-사망후선택');
            await shot(N2.page, '낮2-죽은귀족-관전');
        });

        test(`S08-3 [${plat}] 광대가 노린 귀족이 밤사이 판을 나감 → 희생자 없음, 낮에 "아무 일도" 글 안 뜸 @scenario`, async ({ browser }) => {
            test.setTimeout(420_000);
            const { shot, ps, t } = await seat8(browser, plat, opened, 'S08-3');
            const [H, J1, J2, , , , , N2] = ps;
            await K.toVote(t, 1);
            await K.closeVote(t);
            const { after } = await K.playNight(t, {
                JOKER: () => K.nightActs([[J1, N2, 'JOKER'], [J2, N2, 'JOKER']]),
                DOCTOR: async () => {
                    await shot(N2.page, '밤-나가기직전');
                    await K.leaveGame(N2);
                    await shot(N2.page, '나간사람-방목록');
                },
            });
            expect(after.phase).toBe('DAY');
            const n2 = after.players.find((p) => p.uuid === U(N2));
            expect(n2?.alive, '나간 사람은 죽음 처리').toBe(false);
            expect(after.players.filter((p) => !p.alive).length, '밤에 죽은 사람은 나간 사람 하나뿐').toBe(1);
            // 밤 사이 탈락이 보였으니 "아무 일도" 글 창은 안 뜸 (04 1장 11번)
            await K.expectNoQuietDawn(H);
            await K.expectDead(H, N2);
            await shot(H.page, '낮2-나간사람사망표시-글창없음');
        });

        test(`S08-4 [${plat}] 광대 둘: 첫날 광대1 처형 → 밤에 귀족 죽음 → 둘째 날 광대2 처형 → 시민 승 @scenario`, async ({ browser }) => {
            test.setTimeout(600_000);
            const { shot, ps, t } = await seat8(browser, plat, opened, 'S08-4');
            const [H, J1, J2, D1, D2, G, W, N2] = ps;
            await K.toVote(t, 1);
            await K.toTrial(t, J1, [H, D1, D2, G, W, N2]);
            const e1 = await K.judge(t, { guilty: [H, D1, D2, G, W], notGuilty: [J2] }, { before: () => shot(J1.page, '재판1-광대1피고') });
            expect(e1.phase, '광대 하나 남아 판 계속').toBe('NIGHT');
            await K.keepWatching(J1, shot, '처형된광대1-사망후선택');
            const { after } = await K.playNight(t, {
                JOKER: () => K.nightActs([[J2, N2, 'JOKER']]),
                DOCTOR: () => K.nightActs([[D1, H, 'DOCTOR'], [D2, G, 'DOCTOR']]),
            });
            expect(after.players.find((p) => p.uuid === U(N2))?.alive).toBe(false);
            await K.toVote(t, 2);
            await K.toTrial(t, J2, [H, D1, D2, G, W]);
            const end = await K.judge(t, { guilty: [H, D1, D2, G], notGuilty: [] }, { before: () => shot(H.page, '재판2-광대2피고') });
            expect(end.phase).toBe('ENDED');
            expect(end.winResult?.winner, '마지막 광대 처형 → 시민 승').toBe('CITIZEN');
            await K.expectResultScreen(H, { win: true, team: '시민 진영 승리' });
            await shot(H.page, '결과-귀족승리');
            await K.expectResultScreen(J2, { win: false, team: '시민 진영 승리' });
            await shot(J2.page, '결과-광대2패배');
            await K.expectResultScreen(N2, { win: true, team: '시민 진영 승리' });
            await shot(N2.page, '결과-밤에죽은귀족-승리');
        });
    });
}
