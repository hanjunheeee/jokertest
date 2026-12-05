'use strict';

// 시나리오 시험 5명 판 (S05-1~4): 사람 5명 모두 진짜 브라우저 창, PC 한 번·모바일 한 번
// 목록·의도 근거: docs/시나리오_시험_2026-12-05.md, 사진: reports/scenario-shots/<pc|mobile>/<번호>/
const { test, expect } = require('../../helpers/fixtures');
const K = require('./_kit');

const { U, nick } = K;
const PLATS = ['pc', 'mobile'];

for (const plat of PLATS) {
    test.describe(`5명 [${plat}]`, () => {
        let opened;
        test.beforeEach(() => { opened = []; });
        test.afterEach(async () => { await K.closeAll(opened); });

        test(`S05-1 [${plat}] 정원 7 방에 5명 → 시작 막힘 → 방장이 정원 5로 줄임 → 추천 구성으로 다시 → 시작 @scenario`, async ({ browser }) => {
            test.setTimeout(300_000);
            const shot = K.camera(plat, 'S05-1');
            const ps = await K.openPlayers(browser, 5, plat, opened);
            const [host, ...guests] = ps;
            // 정원 7 방: 추천 구성 광1 의1 경1 마1 귀3
            const room = await K.createRoom(host, { capacity: 7, shot });
            await K.joinAll(guests, room.roomCode);
            await K.waitRoomCount(U(host), 5);
            await K.readyAll(ps);
            await K.waitAllReady(U(host), 5);
            // 모두 준비했어도 정원 7명이 안 차서 시작 못 함 (새 규칙 문구)
            await K.expectStartBlocked(host, '정원 7명이 모두 모여야 시작할 수 있습니다. (지금 5명)');
            await shot(host.page, '대기방-정원7에5명-시작막힘');
            await shot(guests[0].page, '대기방-손님화면');
            // 방장이 방 설정에서 정원을 5로 줄임 → 역할 줄이 5명 추천 구성(광1 의1, 귀3)으로 다시 채워짐
            await K.R.openEditor(host.page);
            await K.expectRoleRows(host.page, 7, K.RECOMMENDED[7]);
            await K.R.fill(host.page, { maxPlayers: 5 });
            await K.R.selectTab(host.page, '일반');
            await K.expectRoleRows(host.page, 5, K.RECOMMENDED[5]);
            await shot(host.page, '설정변경-정원5-추천구성');
            await K.R.saveEditor(host.page);
            await expect.poll(async () => (await K.e2e.roomOf(U(host)))?.settings?.maxPlayers).toBe(5);
            // 설정이 바뀌면 전원 준비가 풀림 → 다시 준비
            for (const g of guests) await expect(g.page.getByRole('button', { name: '준비완료' })).toBeVisible({ timeout: 15_000 });
            await shot(host.page, '설정바꾼뒤-준비풀림');
            await K.readyAll(ps);
            await K.waitAllReady(U(host), 5);
            // 정원 5에 5명 모두 준비 → 시작 단추가 켜져야 함 (못 켜지면 증거 사진 남기고 방장 새로고침으로 넘어가 다음을 봄)
            await K.expectStartableAfterCapacityChange(host, shot);
            const roles = { [U(ps[0])]: 'CITIZEN', [U(ps[1])]: 'JOKER', [U(ps[2])]: 'DOCTOR', [U(ps[3])]: 'CITIZEN', [U(ps[4])]: 'CITIZEN' };
            const t = await K.startGame({ host, players: ps, roles });
            t.roles = roles;
            const s = await t.state();
            const count = (role) => s.players.filter((p) => p.role === role).length;
            expect({ JOKER: count('JOKER'), DOCTOR: count('DOCTOR'), GUARD: count('GUARD'), WITCH_HUNTER: count('WITCH_HUNTER'), CITIZEN: count('CITIZEN') })
                .toEqual({ JOKER: 1, DOCTOR: 1, GUARD: 0, WITCH_HUNTER: 0, CITIZEN: 3 });
            await expect(ps[1].page.getByRole('dialog', { name: '내 역할 보기' })).toContainText('광대');
            await shot(ps[1].page, '역할확인-광대');
            await expect(ps[2].page.getByRole('dialog', { name: '내 역할 보기' })).toContainText('의사');
            await shot(ps[2].page, '역할확인-의사');
        });

        test(`S05-3 [${plat}] 광1 의1 귀3: 셋이 찍었다가 하나가 기권으로 바꿈 → 재판 없음 → 밤에 의사가 광대 대상을 살림 @scenario`, async ({ browser }) => {
            test.setTimeout(420_000);
            const shot = K.camera(plat, 'S05-3');
            const ps = await K.openPlayers(browser, 5, plat, opened);
            const [A0, J, D, C3, X] = ps;
            const roles = { [U(A0)]: 'CITIZEN', [U(J)]: 'JOKER', [U(D)]: 'DOCTOR', [U(C3)]: 'CITIZEN', [U(X)]: 'CITIZEN' };
            const t = await K.setupGame({ players: ps, capacity: 5, roles, shot, revealOf: [J] });
            await K.toVote(t, 1);
            // A0·D·C3이 X를 찍음 → 현황 3표
            await K.votes([[A0, X], [D, X], [C3, X]]);
            await K.expectVoteStatus(A0, { done: 3, total: 5, target: X, count: 3, shot, label: '투표현황-3표' });
            // C3이 마음을 바꿔 기권 → X 2표, 기권 셋(C3·안 낸 J·X)
            await K.abstain(C3);
            await K.expectVoteStatus(A0, { done: 3, total: 5, target: X, count: 2, shot, label: '투표현황-기권으로바꿈' });
            const after = await K.closeVote(t);
            expect(after.phase, '기권이 많으면 재판 없이 밤').toBe('NIGHT');
            // PC는 밤 안내 아래 까닭 한 줄 (02 1-5 6번), 모바일은 아직 안내 글만
            if (plat === 'pc') {
                await expect(A0.page.getByText('기권이 많아 재판이 열리지 않았습니다')).toBeVisible({ timeout: 15_000 });
            }
            await shot(A0.page, '밤-재판없음');
            // 밤: 광대가 X를 노림, 의사가 X를 보호 → 아무도 안 죽음
            await K.toTurn(t, 'JOKER', 1);
            await K.nightActs([[J, X, 'JOKER']]);
            await shot(J.page, '밤-광대가X암살');
            await K.toTurn(t, 'DOCTOR', 1);
            await K.nightActs([[D, X, 'DOCTOR']]);
            await shot(D.page, '밤-의사가X보호');
            const day2 = await K.toDay(t, 2);
            expect(day2.players.every((p) => p.alive), '아무도 안 죽음').toBe(true);
            // 낮 시작: 모두에게 "지난밤 아무 일도 일어나지 않았습니다" (04 3장 의사가 광대 대상을 살림), 광대에게만 암살 실패 글
            await K.expectQuietDawn(A0);
            await shot(A0.page, '낮2-아무일도없음');
            await K.expectQuietDawn(J);
            await K.A.expectResult(J.page, [K.A.ASSASSIN_FAILED_TEXT]);
            await shot(J.page, '낮2-광대-암살실패');
            // 의사가 살렸다는 사실은 따로 안 알림 (광대가 안 죽인 밤과 같음)
            await K.expectQuietDawn(X);
            await shot(X.page, '낮2-살아난X');
        });

        test(`S05-2 [${plat}] 광2 의2 귀1: 낮 표 동점 → 재판 없음 → 광대 둘이 다른 사람을 노림 → 아무도 안 죽음 @scenario`, async ({ browser }) => {
            test.setTimeout(420_000);
            const shot = K.camera(plat, 'S05-2');
            const ps = await K.openPlayers(browser, 5, plat, opened);
            const [N, J1, J2, D1, D2] = ps;
            const roles = K.rolesOf(ps, ['CITIZEN', 'JOKER', 'JOKER', 'DOCTOR', 'DOCTOR']);
            const custom = { JOKER: 2, DOCTOR: 2, GUARD: 0, WITCH_HUNTER: 0 };
            const t = await K.setupGame({ players: ps, capacity: 5, custom, roles, shot, revealOf: [J1, N] });
            await K.expectComposition(t, { JOKER: 2, DOCTOR: 2, CITIZEN: 1 });
            await K.toVote(t, 1);
            // N·D1 → J1 (2표), J1·J2 → N (2표), D2 → J2 (1표) → 최다 동점
            await K.votes([[N, J1], [D1, J1], [J1, N], [J2, N], [D2, J2]]);
            await K.expectVoteStatus(N, { done: 5, total: 5, target: J1, count: 2, shot, label: '투표현황-동점' });
            const after = await K.closeVote(t);
            expect(after.phase, '최다 동점이면 재판 없이 밤 (02 1-5 4번)').toBe('NIGHT');
            if (plat === 'pc') await expect(N.page.getByText('최다 득표가 동점이라 재판이 열리지 않았습니다')).toBeVisible({ timeout: 15_000 });
            await shot(N.page, '밤-동점이라재판없음');
            const { after: day2 } = await K.playNight(t, {
                JOKER: async () => {
                    await K.nightActs([[J1, D1, 'JOKER'], [J2, D2, 'JOKER']]);
                    await shot(J1.page, '밤-광대1이D1암살');
                    await shot(J2.page, '밤-광대2가D2암살');
                },
            });
            expect(day2.phase).toBe('DAY');
            expect(day2.players.every((p) => p.alive), '광대 둘이 다르게 고르면 아무도 안 죽음 (04 3장)').toBe(true);
            await K.expectQuietDawn(N);
            await shot(N.page, '낮2-아무일도없음');
            await K.expectQuietDawn(J1);
            await shot(J1.page, '낮2-광대화면');
        });

        test(`S05-4 [${plat}] 광2 의1 귀2: 첫날 귀족을 처형 → 광대 2 : 나머지 2 → 그 자리에서 광대 승 @scenario`, async ({ browser }) => {
            test.setTimeout(420_000);
            const shot = K.camera(plat, 'S05-4');
            const ps = await K.openPlayers(browser, 5, plat, opened);
            const [N1, J1, J2, D, N2] = ps;
            const roles = K.rolesOf(ps, ['CITIZEN', 'JOKER', 'JOKER', 'DOCTOR', 'CITIZEN']);
            const t = await K.setupGame({ players: ps, capacity: 5, custom: { JOKER: 2, DOCTOR: 1 }, roles, shot, revealOf: [J2] });
            await K.expectComposition(t, { JOKER: 2, DOCTOR: 1, CITIZEN: 2 });
            await K.toVote(t, 1);
            await K.toTrial(t, N2, [N1, J1, J2]);
            await K.openTrial(N2);
            await shot(N2.page, '재판-피고화면');
            await K.sayInTrial(N2, '저는 귀족입니다');
            await K.expectTrialChat(N1, '저는 귀족입니다');
            const end = await K.judge(t, { guilty: [J1, J2, D], notGuilty: [N1] }, { before: () => shot(N1.page, '재판-유죄3무죄1') });
            // 남은 사람 광대 2 · 나머지 2 → 같아도 광대 승 (05 승패 조건), 재판 확정 직후 승패 확인
            expect(end.phase, '재판 뒤 바로 판 끝').toBe('ENDED');
            expect(end.winResult?.winner, '광대 승').toBe('JOKER');
            await K.expectResultScreen(J1, { win: true, team: '광대 진영 승리' });
            await shot(J1.page, '결과-광대승리');
            await K.expectResultScreen(N1, { win: false, team: '광대 진영 승리' });
            await shot(N1.page, '결과-귀족패배');
            await K.expectResultScreen(N2, { win: false, team: '광대 진영 승리' });
            await shot(N2.page, '결과-처형된귀족');
        });
    });
}
