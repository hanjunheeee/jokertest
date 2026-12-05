'use strict';

// 시나리오 시험 9명 판 (S09-1~4): 사람 9명 모두 진짜 브라우저 창, PC 한 번·모바일 한 번
// 추천 구성 광2 의2 경2 마1 귀2, 목록·의도 근거: docs/시나리오_시험_2026-12-05.md
const { test, expect } = require('../../helpers/fixtures');
const K = require('./_kit');

const { U, nick } = K;
const PLATS = ['pc', 'mobile'];
const ROLES9 = ['CITIZEN', 'JOKER', 'JOKER', 'DOCTOR', 'DOCTOR', 'GUARD', 'GUARD', 'WITCH_HUNTER', 'CITIZEN'];

async function seat9(browser, plat, opened, id, revealOf = (ps) => [ps[1]]) {
    const shot = K.camera(plat, id);
    const ps = await K.openPlayers(browser, 9, plat, opened);
    const t = await K.setupGame({ players: ps, capacity: 9, roles: K.rolesOf(ps, ROLES9), shot, revealOf: revealOf(ps) });
    await K.expectComposition(t, { JOKER: 2, DOCTOR: 2, GUARD: 2, WITCH_HUNTER: 1, CITIZEN: 2 });
    return { shot, ps, t };
}

for (const plat of PLATS) {
    test.describe(`9명 [${plat}]`, () => {
        let opened;
        test.beforeEach(() => { opened = []; });
        test.afterEach(async () => { await K.closeAll(opened); });

        test(`S09-1 [${plat}] 처형된 귀족(죽은 사람)은 밤에 광대 채팅을 봄, 산 귀족·의사는 못 봄, 죽은 사람 말은 산 사람이 못 봄 @scenario`, async ({ browser }) => {
            test.setTimeout(480_000);
            const { shot, ps, t } = await seat9(browser, plat, opened, 'S09-1');
            const [H, J1, J2, D1, D2, G1, , , N2] = ps;
            const tag = Math.random().toString(36).slice(2, 6);
            const nightJ = `광대밤말${tag}`;
            const deadSay = `죽은자말${tag}`;
            await K.toVote(t, 1);
            await K.toTrial(t, N2, [H, J1, J2, D1, D2, G1]);
            const e = await K.judge(t, { guilty: [H, J1, J2, D1], notGuilty: [] });
            expect(e.phase).toBe('NIGHT');
            expect(e.players.find((p) => p.uuid === U(N2))?.alive).toBe(false);
            await K.keepWatching(N2, shot, '처형된귀족-사망후선택');
            for (const p of [H, J1, J2, D1]) await K.calmDown(p);
            await K.say(J1, nightJ);
            await K.expectSees(J2, nightJ);
            await shot(J2.page, '밤-광대2-동료말');
            // 죽은 사람은 광대 밤 채팅을 읽을 수 있음 (2026-12-03 바뀐 규칙)
            await K.expectSees(N2, nightJ);
            const look = await K.chatLook(N2, nightJ);
            await shot(N2.page, '밤-죽은귀족이-광대말봄');
            expect.soft(look.red, `죽은 사람 화면에서도 광대 말은 붉은 말풍선 (${JSON.stringify(look)})`).toBe(true);
            await K.expectNotSees(H, nightJ);
            await K.expectNotSees(D1, nightJ, { waitMs: 0 });
            await shot(H.page, '밤-산귀족-광대말안보임');
            // 죽은 사람 말은 죽은 사람끼리만
            await K.say(N2, deadSay);
            await K.expectNotSees(H, deadSay);
            await K.expectNotSees(J1, deadSay, { waitMs: 0 });
            await shot(N2.page, '밤-죽은사람말');
        });

        test(`S09-2 [${plat}] 경비원 둘이 서로 다른 사람을 조사 → 둘 다 결과 없음, 첫 밤 마녀사냥꾼 차례 없음 @scenario`, async ({ browser }) => {
            test.setTimeout(420_000);
            const { shot, ps, t } = await seat9(browser, plat, opened, 'S09-2', (p) => [p[5]]);
            const [, J1, , D1, , G1, G2] = ps;
            await K.toVote(t, 1);
            await K.closeVote(t);
            const { turns, after } = await K.playNight(t, {
                GUARD: async () => {
                    await K.nightActs([[G1, J1, 'GUARD'], [G2, D1, 'GUARD']]);
                    await shot(G1.page, '밤-경비원1-광대조사');
                    await shot(G2.page, '밤-경비원2-의사조사');
                },
            });
            expect(turns).toEqual(['JOKER', 'DOCTOR', 'GUARD']);
            expect(after.players.every((p) => p.alive)).toBe(true);
            for (const g of [G1, G2]) {
                await K.expectQuietDawn(g);
                await K.sleep(3_000);
                await expect(K.A.resultDialog(g.page), '경비원 둘이 다르게 고르면 아무도 결과 못 받음 (04 3장)').toHaveCount(0);
            }
            await shot(G1.page, '낮2-경비원1-결과없음');
            await shot(G2.page, '낮2-경비원2-결과없음');
        });

        test(`S09-3 [${plat}] 4표 : 4표 + 기권 1 → 최다 동점 → 재판 없이 밤 @scenario`, async ({ browser }) => {
            test.setTimeout(420_000);
            const { shot, ps, t } = await seat9(browser, plat, opened, 'S09-3');
            const [H, J1, J2, D1, D2, G1, G2, W, N2] = ps;
            await K.toVote(t, 1);
            await K.votes([[H, J1], [D1, J1], [D2, J1], [G1, J1], [J1, H], [J2, H], [G2, H], [W, H]]);
            await K.abstain(N2);
            await K.expectVoteStatus(N2, { done: 9, total: 9, target: J1, count: 4, shot, label: '투표현황-4대4' });
            await K.expectVoteStatus(N2, { done: 9, total: 9, target: H, count: 4 });
            const s = await K.closeVote(t);
            expect(s.phase, '최다 동점 → 밤').toBe('NIGHT');
            expect(s.players.every((p) => p.alive)).toBe(true);
            if (plat === 'pc') await expect(H.page.getByText('최다 득표가 동점이라 재판이 열리지 않았습니다')).toBeVisible({ timeout: 15_000 });
            await shot(H.page, '밤-동점이라재판없음');
            await shot(J1.page, '밤-광대화면');
        });

        test(`S09-4 [${plat}] 재판 유죄 3 : 무죄 3 (2명은 안 냄) → 동점은 무죄 → 광대 살아서 밤 @scenario`, async ({ browser }) => {
            test.setTimeout(420_000);
            const { shot, ps, t } = await seat9(browser, plat, opened, 'S09-4');
            const [H, J1, J2, D1, D2, G1, G2, W] = ps;
            await K.toVote(t, 1);
            await K.toTrial(t, J1, [H, D1, D2, G1, G2, W]);
            await K.openTrial(J1);
            await shot(J1.page, '재판-피고광대');
            const end = await K.judge(t, { guilty: [H, D1, D2], notGuilty: [J2, G1, G2] }, { before: () => shot(H.page, '재판-3대3') });
            expect(end.phase, '동점은 무죄 → 밤 (03)').toBe('NIGHT');
            expect(end.players.find((p) => p.uuid === U(J1))?.alive).toBe(true);
            await K.calmDown(H);
            await shot(H.page, '무죄-밤');
            await K.calmDown(J1);
            await shot(J1.page, '무죄-광대화면');
            void nick;
        });
    });
}
