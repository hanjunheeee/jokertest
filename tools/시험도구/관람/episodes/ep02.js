'use strict';

// 2편 에피소드 파일 — 6인 조정 구성 의사 구출·동료 배지·무죄(장면 1~7)를 실제 클릭으로 실행함
// director.js가 부름 — 대본은 docs/관람_스토리/02-6인-의사구출-동료-무죄.md

// 판 상태가 조건을 만족할 때까지 250ms 간격으로 기다림
async function waitPhase(ctx, gameId, predicate, errorMsg, { slot = 1, timeoutMs = 20_000 } = {}) {
    let state = null;
    await ctx.check(async () => {
        state = await ctx.e2e.game(gameId);
        return Boolean(state && predicate(state));
    }, errorMsg, { slot, timeoutMs });
    return state;
}

// 긴 타이머 단계를 관람용 호흡 뒤 advance 손잡이로 넘김
async function advanceUntil(ctx, gameId, predicate, errorMsg, { slot = 1, maxSteps = 12 } = {}) {
    for (let i = 0; i < maxSteps; i += 1) {
        const cur = await ctx.e2e.game(gameId);
        if (cur && predicate(cur)) return cur;
        await ctx.e2e.advance(gameId).catch(() => {});
        await ctx.beat(ctx.selfcheck ? 60 : 400);
    }
    return waitPhase(ctx, gameId, predicate, errorMsg, { slot, timeoutMs: 8000 });
}

module.exports = async function runEp02(ctx) {
    const allSlots = ctx.slots(1, 6);
    await ctx.act.loginAll(allSlots);

    // 장면 1 · 추천 구성에서 조정(광대1·의사2·귀족3)한 6인 방 생성과 시작
    await ctx.scene(1);
    const room = await ctx.act.createRoom(1, ctx.story.roomSettings);
    await ctx.check(
        () => room.room?.settings?.roleCompositionMode === 'custom' && room.room?.settings?.roleCounts?.DOCTOR === 2,
        '조정한 방 설정(의사 2명) 반영 확인 실패',
        { slot: 1 },
    );

    for (const n of [2, 3, 4, 5, 6]) {
        await ctx.act.joinByCode(n, room.roomCode);
    }
    for (const n of allSlots) {
        await ctx.act.ready(n);
    }
    const gameId = await ctx.act.startGame(1, ctx.story.roles);

    // 장면 2 · 3·4번 동료 의사 표시와 판 카드 동료 배지 확인
    await ctx.scene(2);
    const nick3 = ctx.slot(3).account.nickname;
    const nick4 = ctx.slot(4).account.nickname;

    await ctx.act.inspectRoleReveal(3, { close: false });
    await ctx.check(async () => {
        const text = await ctx.slot(3).frame.getByRole('dialog', { name: '내 역할 보기' }).innerText().catch(() => '');
        return text.includes('동료 의사') && text.includes(nick4);
    }, '3번 역할 창 동료 의사(4번) 표시 확인 실패', { slot: 3 });

    await ctx.act.inspectRoleReveal(4, { close: false });
    await ctx.check(async () => {
        const text = await ctx.slot(4).frame.getByRole('dialog', { name: '내 역할 보기' }).innerText().catch(() => '');
        return text.includes('동료 의사') && text.includes(nick3);
    }, '4번 역할 창 동료 의사(3번) 표시 확인 실패', { slot: 4 });

    await ctx.beat(ctx.selfcheck ? 80 : 1000);
    await advanceUntil(ctx, gameId, (g) => g.phase === 'DAY', '1일차 낮 진입 실패', { slot: 3 });
    await ctx.beat(ctx.selfcheck ? 60 : 600);
    await ctx.act.clearOverlays(allSlots);

    await ctx.focus(3);
    await ctx.check(async () => {
        const badge3 = await ctx.slot(3).frame.locator('[data-ingame-ally-badge="동료 의사"]').innerText().catch(() => '');
        const badge4 = await ctx.slot(4).frame.locator('[data-ingame-ally-badge="동료 의사"]').innerText().catch(() => '');
        return badge3.trim() === '동료' && badge4.trim() === '동료';
    }, '의사 동료 카드 배지 확인 실패', { slot: 3 });

    // 장면 3 · 1일차 낮 투표 기권 과반(1표 vs 기권 5)으로 재판 없이 밤 직행
    await ctx.scene(3);
    await ctx.act.readyForVote(allSlots);
    await waitPhase(ctx, gameId, (g) => g.phase === 'DAY' && g.dayPhase === 'DAY_VOTE', '1일차 낮 투표 진입 실패', { slot: 1 });

    await ctx.act.voteCard(1, 6);
    for (const n of [2, 3, 4, 5, 6]) {
        await ctx.act.abstain(n);
    }

    await waitPhase(ctx, gameId, (g) => g.phase === 'NIGHT', '기권 과반 뒤 밤 직행 실패', { slot: 2, timeoutMs: 15_000 });
    await ctx.focus(2);
    await ctx.check(async () => {
        const dlg = ctx.slot(2).frame.getByRole('dialog', { name: '단계 전환 안내' });
        const text = await dlg.innerText().catch(() => '');
        return text.includes('밤이 되었습니다') && text.includes('기권이 많아 재판이 열리지 않았습니다');
    }, '기권 과반 밤 전환 안내 문구 확인 실패', { slot: 2 });
    await ctx.act.clearOverlays(allSlots);

    // 장면 4 · 1일차 밤 광대(2번) 5번 암살 → 의사(3·4번) 밤 채팅 후 둘 다 5번 보호
    await ctx.scene(4);
    await waitPhase(ctx, gameId, (g) => g.phase === 'NIGHT' && g.nightTurnRole === 'JOKER', '광대 밤 차례 대기 실패', { slot: 2 });
    await ctx.act.nightAct(2, 5, '암살');

    await waitPhase(ctx, gameId, (g) => g.phase === 'NIGHT' && g.nightTurnRole === 'DOCTOR', '의사 밤 차례 진입 실패', { slot: 3, timeoutMs: 15_000 });
    await ctx.act.clearOverlays([3, 4]);
    await ctx.act.say(3, '오늘 밤 5번이 위험해 보이니 같이 보호합시다!');
    await ctx.act.say(4, '알겠습니다. 저도 5번 보호할게요.');
    await ctx.act.nightAct(3, 5, '보호');
    await ctx.act.nightAct(4, 5, '보호');

    await waitPhase(ctx, gameId, (g) => g.phase === 'DAY' && g.dayIndex === 2, '2일차 아침 진입 실패', { slot: 1, timeoutMs: 20_000 });

    // 장면 5 · 2일차 아침 조용한 밤 확인 — 의사 구출 별도 문구 미노출 검증
    await ctx.scene(5);
    const f1 = ctx.slot(1).frame;
    await ctx.check(async () => {
        const quietEl = f1.locator('[data-ingame-dawn-report="QUIET"]');
        const msg = await quietEl.innerText().catch(() => '');
        const bodyText = await f1.locator('body').innerText().catch(() => '');
        return msg.includes('지난밤 아무 일도 일어나지 않았습니다') && !bodyText.includes('살려냈');
    }, '2일차 아침 조용한 밤 문구(구출 미노출) 확인 실패', { slot: 1 });

    await ctx.beat(ctx.selfcheck ? 80 : 1200);
    await ctx.act.clearOverlays(allSlots, { quietDawn: true });
    const afterNight1 = await ctx.e2e.game(gameId);
    await ctx.check(() => afterNight1.players.every((p) => p.alive), '의사 구출 뒤 전원 생존 확인 실패', { slot: 1 });

    // 장면 6 · 2일차 재판 5번 피고 — 유죄 2·무죄 2 동률 무죄 처리
    await ctx.scene(6);
    await ctx.act.readyForVote(allSlots);
    await waitPhase(ctx, gameId, (g) => g.phase === 'DAY' && g.dayPhase === 'DAY_VOTE', '2일차 낮 투표 진입 실패', { slot: 5 });

    for (const n of [1, 2, 3, 4]) {
        await ctx.act.voteCard(n, 5);
    }
    await ctx.act.abstain(5);
    await ctx.act.abstain(6);

    await waitPhase(ctx, gameId, (g) => g.phase === 'TRIBUNAL', '2일차 5번 재판 회부 실패', { slot: 5, timeoutMs: 15_000 });
    await ctx.act.tribunalVote(1, 'GUILTY');
    await ctx.act.tribunalVote(2, 'GUILTY');
    await ctx.act.tribunalVote(3, 'NOT_GUILTY');
    await ctx.act.tribunalVote(4, 'NOT_GUILTY');

    await ctx.beat(ctx.selfcheck ? 80 : 1200);
    await advanceUntil(ctx, gameId, (g) => g.phase === 'NIGHT', '재판 동률 무죄 뒤 2일차 밤 진입 실패', { slot: 1 });
    await ctx.check(async () => {
        const text = await f1.getByRole('dialog', { name: '단계 전환 안내' }).innerText().catch(() => '');
        return text.includes('밤이 되었습니다');
    }, '재판 무죄 뒤 밤 전환 안내 확인 실패', { slot: 1 });
    const afterTrial2 = await ctx.e2e.game(gameId);
    await ctx.check(() => afterTrial2.players.every((p) => p.alive), '동률 무죄 뒤 5번 생존 확인 실패', { slot: 5 });
    await ctx.act.clearOverlays(allSlots);

    // 장면 7 · 2일차 밤 광대 무행동 후 3일차 2번(광대) 처형으로 시민 승
    await ctx.scene(7);
    await ctx.focus(2);
    await ctx.beat(ctx.selfcheck ? 80 : 1000);
    await advanceUntil(ctx, gameId, (g) => g.phase === 'DAY' && g.dayIndex === 3, '2일차 밤 무행동 뒤 3일차 아침 진입 실패', { slot: 2 });

    await ctx.check(async () => {
        const msg = await ctx.slot(2).frame.locator('[data-ingame-dawn-report="QUIET"]').innerText().catch(() => '');
        return msg.includes('지난밤 아무 일도 일어나지 않았습니다');
    }, '광대 무행동 뒤 3일차 조용한 밤 확인 실패', { slot: 2 });
    await ctx.beat(ctx.selfcheck ? 80 : 1000);
    await ctx.act.clearOverlays(allSlots, { quietDawn: true });

    await ctx.act.readyForVote(allSlots);
    await waitPhase(ctx, gameId, (g) => g.phase === 'DAY' && g.dayPhase === 'DAY_VOTE', '3일차 낮 투표 진입 실패', { slot: 1 });
    for (const n of [1, 3, 4, 5, 6]) {
        await ctx.act.voteCard(n, 2);
    }
    await ctx.act.abstain(2);

    await waitPhase(ctx, gameId, (g) => g.phase === 'TRIBUNAL', '3일차 광대(2번) 재판 진입 실패', { slot: 2, timeoutMs: 15_000 });
    for (const n of [1, 3, 4, 5, 6]) {
        await ctx.act.tribunalVote(n, 'GUILTY');
    }

    await waitPhase(ctx, gameId, (g) => g.phase === 'ENDED', '3일차 광대 처형 후 시민 승 판 끝 실패', { slot: 1, timeoutMs: 25_000 });
    ctx.syncPlayersFromGame(await ctx.e2e.game(gameId));

    await f1.waitForURL(/\/gameresult/, { timeout: 25_000 });
    const skip1 = f1.getByRole('button', { name: '건너뛰기' });
    await ctx.check(async () => {
        if (await skip1.isVisible().catch(() => false)) await skip1.evaluate((el) => el.click()).catch(() => {});
        return f1.getByText('시민 진영 승리', { exact: true }).isVisible().catch(() => false);
    }, '시민 진영 승리 결과 화면 확인 실패', { slot: 1, timeoutMs: 30_000 });
};
