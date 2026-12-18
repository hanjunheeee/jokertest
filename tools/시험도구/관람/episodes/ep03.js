'use strict';

// 3편 에피소드 파일 — 7인 광대 승·사망자 초대·관전자 퇴장(장면 1~5)을 실제 클릭으로 실행함
// director.js가 부름 — 대본은 docs/관람_스토리/03-7인-광대승-사망자초대-퇴장.md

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

// 해당 칸 지갑 API로 보유 골드 읽기
async function readWalletGold(ctx, slotNo) {
    const s = ctx.slot(slotNo);
    const frame = await ctx.ensureFrame(slotNo);
    return frame.evaluate(async (userId) => {
        const res = await fetch(`/economy/accounts/${userId}/wallet`, { credentials: 'include' });
        const json = await res.json().catch(() => ({}));
        const data = json?.data ?? json;
        return Number(data?.balanceGold ?? NaN);
    }, s.account.uuid);
}

// 아침 살해 연출 영상·문구 정리
async function passDawnKill(ctx, slotNumbers) {
    for (const n of slotNumbers) {
        const f = ctx.slot(n).frame;
        const skip = f.locator('[data-ingame-night-success-kill]').getByRole('button', { name: '건너뛰기', exact: true });
        if (await skip.isVisible().catch(() => false)) {
            await skip.evaluate((el) => el.click()).catch(() => {});
        }
    }
    await ctx.act.clearOverlays(slotNumbers, { keepWatching: true, quietDawn: true });
}

module.exports = async function runEp03(ctx) {
    const allSlots = ctx.slots(1, 8);
    const gameSlots = ctx.slots(1, 7);
    await ctx.act.loginAll(allSlots);

    const beforeGold1 = await readWalletGold(ctx, 1);

    // 장면 1 · 1·8번 친구 맺기 후 7인(광대2) 방 시작 — 7인 카드 배치 확인
    await ctx.scene(1);
    await ctx.act.befriend(1, 8);
    await ctx.act.befriend(5, 8);

    const room = await ctx.act.createRoom(1, ctx.story.roomSettings);
    for (const n of [2, 3, 4, 5, 6, 7]) {
        await ctx.act.joinByCode(n, room.roomCode);
    }
    for (const n of gameSlots) {
        await ctx.act.ready(n);
    }
    const gameId = await ctx.act.startGame(1, ctx.story.roles);

    const f1 = ctx.slot(1).frame;
    await f1.getByRole('dialog', { name: '내 역할 보기' }).waitFor({ state: 'visible', timeout: 15_000 });
    await ctx.beat(ctx.selfcheck ? 80 : 900);
    await advanceUntil(ctx, gameId, (g) => g.phase === 'DAY', '1일차 낮 진입 실패', { slot: 1 });

    await ctx.check(async () => {
        const revealBtn = f1.getByRole('dialog', { name: '내 역할 보기' }).getByRole('button', { name: '확인' });
        if (await revealBtn.isVisible().catch(() => false)) {
            await revealBtn.evaluate((el) => el.click()).catch(() => {});
        }
        const text = await f1.getByRole('dialog', { name: '단계 전환 안내' }).innerText().catch(() => '');
        return text.includes('낮이 되었습니다');
    }, '1일차 낮 안내 문구 확인 실패', { slot: 1 });
    await ctx.act.clearOverlays(gameSlots);

    await ctx.check(async () => f1.evaluate(() => {
        const bands = [...document.querySelectorAll('[data-ingame-nameplate-plain]')];
        const chat = document.querySelector('aside[aria-label="채팅"]');
        if (bands.length !== 7 || !chat) return false;
        const cr = chat.getBoundingClientRect();
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        return bands.every((el) => {
            const r = el.getBoundingClientRect();
            const inView = r.width > 0 && r.height > 0 && r.left >= 0 && r.top >= 0 && r.right <= vw && r.bottom <= vh;
            const noOverlap = r.right <= cr.left || r.left >= cr.right || r.bottom <= cr.top || r.top >= cr.bottom;
            return inView && noOverlap;
        });
    }), '7인 판 이름판과 채팅 창 비겹침 확인 실패', { slot: 1 });

    // 장면 2 · 1일차 재판에서 1번(귀족) 유죄 처형 — '관전 계속하기' 선택
    await ctx.scene(2);
    await ctx.act.readyForVote(gameSlots);
    await waitPhase(ctx, gameId, (g) => g.phase === 'DAY' && g.dayPhase === 'DAY_VOTE', '1일차 낮 투표 진입 실패', { slot: 1 });

    for (const n of [2, 3, 4, 5, 6, 7]) {
        await ctx.act.voteCard(n, 1);
    }
    await ctx.act.abstain(1);

    await waitPhase(ctx, gameId, (g) => g.phase === 'TRIBUNAL', '1일차 1번 재판 회부 실패', { slot: 1, timeoutMs: 15_000 });
    for (const n of [2, 3, 4, 5, 6, 7]) {
        await ctx.act.tribunalVote(n, 'GUILTY');
    }

    await waitPhase(ctx, gameId, (g) => g.phase === 'NIGHT', '1일차 1번 처형 뒤 밤 진입 실패', { slot: 1, timeoutMs: 25_000 });
    ctx.syncPlayersFromGame(await ctx.e2e.game(gameId));

    // 추방 연출·밤 전환 안내를 먼저 걷어 내야 '사망 후 선택' 단추가 안 가려짐
    await ctx.act.clearOverlays([1], { keepWatching: false, quietDawn: true });
    const deadChoice = f1.getByRole('dialog', { name: '사망 후 선택' });
    await ctx.check(
        async () => deadChoice.isVisible().catch(() => false),
        '1번 사망 후 선택 창 미노출',
        { slot: 1, timeoutMs: 15_000 },
    );
    await ctx.act.click(1, deadChoice.getByRole('button', { name: '관전 계속하기' }), '관전 계속하기');
    await ctx.act.clearOverlays([2, 3, 4, 5, 6, 7]);

    // 장면 3 · 방 밖 8번이 대기방 만들어 1번(사망)·5번(생존) 초대 — 사망자 1번 화면만 배너 노출
    await ctx.scene(3);
    await ctx.act.createRoom(8, { maxPlayers: 6 });
    await ctx.act.inviteFriendFromWaitingRoom(8, 1);

    await ctx.focus(1);
    await ctx.check(async () => {
        const banner = await f1.locator('[data-ingame-invite-notice]').innerText().catch(() => '');
        return banner.includes('대기방으로 초대했습니다') && banner.includes('로비로 가면 수락');
    }, '사망 관전자(1번) 화면 게임 초대 배너 확인 실패', { slot: 1 });

    await ctx.act.inviteFriendFromWaitingRoom(8, 5);
    await ctx.check(async () => {
        const modal = ctx.slot(8).frame.getByRole('dialog', { name: '친구초대', exact: true });
        const text = await modal.innerText().catch(() => '');
        return text.includes('지금은 상대를 초대할 수 없습니다.');
    }, '생존자 초대 거절 안내 확인 실패', { slot: 8 });
    const inviteModal8 = ctx.slot(8).frame.getByRole('dialog', { name: '친구초대', exact: true });
    await ctx.act.click(8, inviteModal8.getByRole('button', { name: '친구 초대 닫기' }), '친구 초대 닫기');

    await ctx.focus(5);
    await ctx.beat(ctx.selfcheck ? 60 : 800);
    await ctx.check(
        async () => (await ctx.slot(5).frame.locator('[data-ingame-invite-notice]').count().catch(() => 0)) === 0,
        '생존자(5번) 화면에 초대 배너가 잘못 노출됨',
        { slot: 5 },
    );

    // 장면 4 · 1번(사망자) '게임 나가기' — 비탈주·골드 유지 안내 확인 뒤 방 만들기 가능 확인
    await ctx.scene(4);
    await ctx.act.leaveGame(1, {
        expectConfirmText: '사망한 뒤라 나가도 탈주가 아니며, 골드는 판이 끝나면 그대로 받습니다.',
    });

    const tmpRoom = await ctx.act.createRoom(1, { maxPlayers: 5 });
    await ctx.check(() => Boolean(tmpRoom?.roomCode), '사망자 퇴장 뒤 탈주 제한 없이 방 만들기 실패', { slot: 1 });
    await ctx.act.leaveRoom(1, { deleteRoom: true });
    await ctx.act.goto(1, '/lobby');

    // 장면 5 · 1일차 밤 4번 암살 뒤 2일차 6번 처형(광대 2 ≥ 시민 2) — 광대 승 및 1번 골드 +1 확인
    await ctx.scene(5);
    await waitPhase(ctx, gameId, (g) => g.phase === 'NIGHT' && g.nightTurnRole === 'JOKER', '광대 밤 차례 대기 실패', { slot: 2 });
    await ctx.act.nightAct(2, 4, '암살');
    await ctx.act.nightAct(3, 4, '암살');

    await waitPhase(ctx, gameId, (g) => g.phase === 'NIGHT' && g.nightTurnRole === 'DOCTOR', '의사 밤 차례 진입 실패', { slot: 4, timeoutMs: 15_000 });
    await ctx.act.nightAct(4, 5, '보호');

    await waitPhase(ctx, gameId, (g) => g.phase === 'DAY' && g.dayIndex === 2, '2일차 아침 진입 실패', { slot: 2, timeoutMs: 20_000 });
    await ctx.beat(ctx.selfcheck ? 80 : 1500);
    await passDawnKill(ctx, [2, 3, 4, 5, 6, 7]);
    ctx.syncPlayersFromGame(await ctx.e2e.game(gameId));

    const aliveSlots = [2, 3, 5, 6, 7];
    await ctx.act.readyForVote(aliveSlots);
    await waitPhase(ctx, gameId, (g) => g.phase === 'DAY' && g.dayPhase === 'DAY_VOTE', '2일차 낮 투표 진입 실패', { slot: 2 });

    for (const n of [2, 3, 5, 7]) {
        await ctx.act.voteCard(n, 6);
    }
    await ctx.act.abstain(6);

    await waitPhase(ctx, gameId, (g) => g.phase === 'TRIBUNAL', '2일차 6번 재판 회부 실패', { slot: 2, timeoutMs: 15_000 });
    for (const n of [2, 3, 5, 7]) {
        await ctx.act.tribunalVote(n, 'GUILTY');
    }

    await waitPhase(ctx, gameId, (g) => g.phase === 'ENDED', '광대 2 ≥ 시민 2 광대 승 판 끝 실패', { slot: 2, timeoutMs: 25_000 });
    ctx.syncPlayersFromGame(await ctx.e2e.game(gameId));

    const f2 = ctx.slot(2).frame;
    await f2.waitForURL(/\/gameresult/, { timeout: 25_000 });
    const skip2 = f2.getByRole('button', { name: '건너뛰기' });
    await ctx.check(async () => {
        if (await skip2.isVisible().catch(() => false)) await skip2.evaluate((el) => el.click()).catch(() => {});
        return f2.getByText('광대 진영 승리', { exact: true }).isVisible().catch(() => false);
    }, '광대 진영 승리 결과 화면 확인 실패', { slot: 2, timeoutMs: 30_000 });

    // 먼저 나갔던 1번의 상점 금화가 +1 늘었는지 상점 화면과 지갑 API로 함께 확인
    await ctx.focus(1);
    await ctx.act.click(1, f1.getByRole('navigation', { name: '로비 메뉴' }).getByRole('button', { name: '상점' }), '상점');
    await f1.waitForURL(/\/store/, { timeout: 15_000 });
    const storeSkip = f1.getByRole('button', { name: '인트로 건너뛰기' });
    if (await storeSkip.waitFor({ state: 'visible', timeout: 2500 }).then(() => true, () => false)) {
        await ctx.act.click(1, storeSkip, '상점 인트로 건너뛰기');
    }
    const wantGold = beforeGold1 + 1;
    await ctx.check(async () => {
        const uiVisible = await f1.locator(`[aria-label="무료 재화 ${wantGold}"]`).isVisible().catch(() => false);
        const apiGold = await readWalletGold(ctx, 1).catch(() => NaN);
        return uiVisible && apiGold === wantGold;
    }, `사망 후 퇴장한 1번 골드 +1 지급 확인 실패 (기대: ${wantGold})`, { slot: 1, timeoutMs: 20_000 });

    await ctx.act.leaveRoom(8, { deleteRoom: true });
};
