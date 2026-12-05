'use strict';

// 시나리오 시험 6명 판 (S06-1~4): 사람 6명 모두 진짜 브라우저 창, PC 한 번·모바일 한 번
// 목록·의도 근거: docs/시나리오_시험_2026-12-05.md, 사진: reports/scenario-shots/<pc|mobile>/<번호>/
const { test, expect } = require('../../helpers/fixtures');
const K = require('./_kit');

const { U, nick } = K;
const PLATS = ['pc', 'mobile'];
const SUM_OVER = '지정한 역할 인원의 합이 최대 플레이어 수를 넘습니다.';

for (const plat of PLATS) {
    test.describe(`6명 [${plat}]`, () => {
        let opened;
        test.beforeEach(() => { opened = []; });
        test.afterEach(async () => { await K.closeAll(opened); });

        test(`S06-1 [${plat}] 설정: 추천 구성 → 광대 2(더 못 올림) → 의·경·마 2씩이면 합 8 > 정원 6 오류 → 고쳐서 광2 의1 귀3으로 시작 @scenario`, async ({ browser }) => {
            test.setTimeout(300_000);
            const shot = K.camera(plat, 'S06-1');
            const ps = await K.openPlayers(browser, 6, plat, opened);
            const host = ps[0];
            const page = host.page;
            await K.openSetup(host);
            await K.R.fill(page, { maxPlayers: 6 });
            await K.expectRoleRows(page, 6, K.RECOMMENDED[6]);
            await shot(page, '설정-정원6-추천구성');
            // 광대 2 → 더 올리는 화살표 꺼짐 (각 최대 2)
            await K.R.fill(page, { custom: { JOKER: 2 } });
            await expect(K.R.arrow(page, '광대 인원', '증가')).toBeDisabled();
            await K.expectRoleRows(page, 6, { JOKER: 2, DOCTOR: 1, GUARD: 1 });
            await shot(page, '광대2-더못올림');
            // 의사·경비원·마녀사냥꾼 2씩 → 합 8 > 6 → 오류 글, 귀족 "-"
            await K.R.fill(page, { custom: { DOCTOR: 2, GUARD: 2, WITCH_HUNTER: 2 } });
            for (const label of ['의사 인원', '경비원 인원', '마녀사냥꾼 인원']) await expect(K.R.arrow(page, label, '증가')).toBeDisabled();
            await expect(K.sumLine(page)).toHaveText('지정한 인원 합계: 8 / 6명');
            await expect(K.citizenLine(page)).toHaveText('귀족: - (자동 계산)');
            await expect(page.getByText(SUM_OVER).first()).toBeVisible();
            await shot(page, '합8-정원6-오류');
            // 이 상태로는 방이 안 만들어짐
            const make = page.getByRole('button', { name: '게임 만들기' });
            if (await make.isEnabled()) await make.click();
            await K.sleep(2_000);
            await expect(page).toHaveURL(/\/game-setup/);
            expect(await K.e2e.roomOf(U(host)), '잘못된 구성으로 방이 생김').toBeNull();
            await shot(page, '만들기눌러도-방안생김');
            // 고침: 의1 경0 마0 → 광2 의1 귀3
            await K.R.fill(page, { custom: { DOCTOR: 1, GUARD: 0, WITCH_HUNTER: 0 } });
            await K.expectRoleRows(page, 6, { JOKER: 2, DOCTOR: 1 });
            await expect(page.getByText(SUM_OVER)).toHaveCount(0);
            await shot(page, '고친구성-광2의1귀3');
            const room = await K.finishCreate(host, 6);
            expect(room.settings.roleCounts, '서버 방 구성').toMatchObject({ JOKER: 2, DOCTOR: 1, GUARD: 0, WITCH_HUNTER: 0 });
            const roles = K.rolesOf(ps, ['CITIZEN', 'JOKER', 'JOKER', 'DOCTOR', 'CITIZEN', 'CITIZEN']);
            const t = await K.setupGame({ players: ps, capacity: 6, roles, shot, revealOf: [ps[1], ps[3]], room });
            await K.expectComposition(t, { JOKER: 2, DOCTOR: 1, CITIZEN: 3 });
        });

        test(`S06-2 [${plat}] 광1 의1 경1 귀3: 모두 기권 → 밤에 광대가 경비원을 노림, 의사는 딴 사람 → 경비원은 조사해도 결과 없이 죽음 @scenario`, async ({ browser }) => {
            test.setTimeout(420_000);
            const shot = K.camera(plat, 'S06-2');
            const ps = await K.openPlayers(browser, 6, plat, opened);
            const [N1, J, D, G] = ps;
            const roles = K.rolesOf(ps, ['CITIZEN', 'JOKER', 'DOCTOR', 'GUARD', 'CITIZEN', 'CITIZEN']);
            const t = await K.setupGame({ players: ps, capacity: 6, roles, shot, revealOf: [G] });
            await K.toVote(t, 1);
            const night = await K.closeVote(t);
            expect(night.phase, '아무도 안 찍으면 밤').toBe('NIGHT');
            if (plat === 'pc') await expect(N1.page.getByText('모두 기권하여 재판이 열리지 않았습니다')).toBeVisible({ timeout: 15_000 });
            await shot(N1.page, '밤-모두기권');
            const { turns, after } = await K.playNight(t, {
                JOKER: async () => { await K.nightActs([[J, G, 'JOKER']]); await shot(J.page, '밤-광대가경비원암살'); },
                DOCTOR: async () => { await K.nightActs([[D, N1, 'DOCTOR']]); },
                GUARD: async () => { await K.nightActs([[G, J, 'GUARD']]); await shot(G.page, '밤-노려진경비원이조사'); },
            });
            expect(turns, '밤 차례 순서').toEqual(['JOKER', 'DOCTOR', 'GUARD']);
            expect(after.players.find((p) => p.uuid === U(G))?.alive, '경비원 죽음').toBe(false);
            await K.expectDead(N1, G);
            await shot(N1.page, '낮2-경비원사망표시');
            // 노려져 죽은 경비원은 결과를 못 받음 (04 3장 "광대가 경비원을 노리고 의사가 못 살림")
            await K.keepWatching(G, shot, '낮2-경비원-사망후선택');
            await K.sleep(3_000);
            await expect(K.A.resultDialog(G.page)).toHaveCount(0);
            await shot(G.page, '낮2-경비원-조사결과없음');
        });

        test(`S06-3 [${plat}] 광2 의1 귀3 채팅: 밤 광대 채팅은 광대끼리만(붉은 말풍선), 귀족은 밤 채팅 못 씀, 낮 채팅은 밤에도 보임, 밤 채팅은 다음 날·다음 밤엔 없음 @scenario`, async ({ browser }) => {
            test.setTimeout(480_000);
            const shot = K.camera(plat, 'S06-3');
            const ps = await K.openPlayers(browser, 6, plat, opened);
            const [N1, J1, J2, D] = ps;
            const roles = K.rolesOf(ps, ['CITIZEN', 'JOKER', 'JOKER', 'DOCTOR', 'CITIZEN', 'CITIZEN']);
            const t = await K.setupGame({ players: ps, capacity: 6, custom: { JOKER: 2, DOCTOR: 1, GUARD: 0 }, roles, shot, revealOf: [J1] });
            const tag = Math.random().toString(36).slice(2, 6);
            const dayN = `낮말귀족${tag}`;
            const dayJ = `낮말광대${tag}`;
            const nightJ = `밤광대말${tag}`;
            const nightD = `밤의사말${tag}`;
            await t.advanceUntil('DAY');
            await K.say(N1, dayN);
            await K.say(J1, dayJ);
            for (const p of [D, J2]) { await K.expectSees(p, dayN); await K.expectSees(p, dayJ); }
            await shot(D.page, '낮-채팅');
            await t.advanceUntil('NIGHT');
            for (const p of ps) await K.calmDown(p);
            // 밤: 광대1 말 → 광대2만 봄(붉음), 의사·귀족은 못 봄
            await K.say(J1, nightJ);
            await K.expectSees(J2, nightJ);
            const look = await K.chatLook(J2, nightJ);
            expect(look.red, `광대 밤 채팅은 붉은 말풍선 (${JSON.stringify(look)})`).toBe(true);
            await shot(J2.page, '밤-광대2가-광대1말봄');
            await K.expectNotSees(D, nightJ);
            await K.expectNotSees(N1, nightJ);
            // 귀족은 밤 채팅 못 씀
            await expect(N1.page.getByText('밤에는 귀족이 채팅을 쓸 수 없습니다').first()).toBeVisible({ timeout: 15_000 });
            // 낮 채팅은 밤에도 보임 (귀족·의사·광대 모두)
            for (const p of [N1, D, J2]) { await K.expectSees(p, dayN); await K.expectSees(p, dayJ); }
            await shot(N1.page, '밤-귀족화면-채팅닫힘-낮말보임');
            // 의사 밤 말: 낮과 같은 흰 말풍선, 광대는 못 봄
            await K.say(D, nightD);
            const dLook = await K.chatLook(D, nightD);
            expect(dLook.red, `의사 밤 채팅은 붉지 않음 (${JSON.stringify(dLook)})`).toBe(false);
            await shot(D.page, '밤-의사말-흰말풍선');
            await K.expectNotSees(J2, nightD, { waitMs: 500 });
            await K.expectNotSees(N1, nightD, { waitMs: 0 });
            // 다음 날: 밤 채팅은 지워짐
            await K.playNight(t, {});
            await K.toVote(t, 2);
            await K.expectNotSees(J2, nightJ);
            await K.expectNotSees(J1, nightJ, { waitMs: 0 });
            await K.expectNotSees(D, nightD, { waitMs: 0 });
            await shot(J2.page, '낮2-밤채팅없어짐');
            // 다음 밤에도 안 보임
            await K.closeVote(t);
            for (const p of [J1, J2]) await K.calmDown(p);
            await K.expectNotSees(J2, nightJ, { waitMs: 2_000 });
            await K.expectNotSees(J1, nightJ, { waitMs: 0 });
            await shot(J2.page, '밤2-지난밤채팅없음');
        });

        test(`S06-4 [${plat}] 광1 의1 경1 귀3: 투표한 사람이 끊겼다 다시 들어옴(표 남음) → 재판 무죄 3 : 유죄 2 → 처형 없이 밤 @scenario`, async ({ browser }) => {
            test.setTimeout(420_000);
            const shot = K.camera(plat, 'S06-4');
            const ps = await K.openPlayers(browser, 6, plat, opened);
            const [N1, J, D, G, N2, N3] = ps;
            const roles = K.rolesOf(ps, ['CITIZEN', 'JOKER', 'DOCTOR', 'GUARD', 'CITIZEN', 'CITIZEN']);
            const t = await K.setupGame({ players: ps, capacity: 6, roles, shot, revealOf: [J] });
            await K.toVote(t, 1);
            await K.votes([[N1, J], [D, J], [G, J], [N2, J]]);
            await K.expectVoteStatus(N1, { done: 4, total: 6, target: J, count: 4, shot, label: '투표현황-4표' });
            // N2가 끊겼다가(탭 닫음) 같은 단계 안에 다시 들어옴 → 판 그대로, 낸 표 남음 (07 3장 요약표)
            await K.reconnect(N2);
            await K.calmDown(N2);
            await expect(N2.page.getByRole('button', { name: '기권' }).first()).toBeVisible({ timeout: 20_000 });
            await shot(N2.page, '다시들어온N2');
            await K.expectVoteStatus(N1, { done: 4, total: 6, target: J, count: 4, shot, label: '다시들어온뒤-표그대로' });
            await K.expectVoteStatus(N2, { done: 4, total: 6, target: J, count: 4 });
            const s = await K.closeVote(t);
            expect(s.phase).toBe('TRIBUNAL');
            expect(s.tribunal.defendantUuid).toBe(U(J));
            const end = await K.judge(t, { guilty: [N1, N3], notGuilty: [D, G, N2] }, { before: () => shot(N1.page, '재판-유죄2무죄3') });
            // 유죄 수가 무죄보다 많아야 처형 (03) → 무죄, 같은 날 밤
            expect(end.phase, '무죄면 밤').toBe('NIGHT');
            expect(end.players.find((p) => p.uuid === U(J))?.alive, '피고 살아 있음').toBe(true);
            await K.calmDown(N1);
            await shot(N1.page, '무죄-밤');
            await shot(J.page, '무죄-피고화면');
        });
    });
}
