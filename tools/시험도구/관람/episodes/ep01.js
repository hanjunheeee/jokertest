'use strict';

// 1편 에피소드 파일 — 5인 정석 시민 승과 같은 방 복귀(장면 1~10)를 실제 클릭으로 실행함
// director.js가 부름 — 대본은 docs/관람_스토리/01-5인-정석시민승-복귀.md
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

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

// 아침 살해 연출 영상·문구가 끝날 때까지 기다려 정리함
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

module.exports = async function runEp01(ctx) {
    const allSlots = ctx.slots(1, 5);
    await ctx.act.loginAll(allSlots);

    // 장면 1 · 방장의 5인 방 생성과 시작 잠김 확인
    await ctx.scene(1);
    const room = await ctx.act.createRoom(1, ctx.story.roomSettings);
    const f1 = ctx.slot(1).frame;
    const nick1 = ctx.slot(1).account.nickname;

    // 12월 3일 개편으로 PC 대기방에서 방 이름·앉은 수/정원 줄이 빠짐 — 지금 보이는 인원 머리말(파티 인원 1명)을 확인함
    await ctx.check(async () => f1.getByLabel('파티 인원 1명', { exact: true }).isVisible().catch(() => false),
        '대기방 파티 인원(1명) 표시 확인 실패', { slot: 1 });

    // 초대코드 공유 창으로 6자리 코드가 화면에 뜨는지 확인 뒤 닫음
    await ctx.act.click(1, f1.getByRole('button', { name: '초대코드 공유' }), '초대코드 공유');
    await ctx.check(async () => {
        const cells = f1.getByRole('dialog', { name: '방코드' }).getByRole('textbox', { name: /방 코드 \d번째 자리/ });
        if ((await cells.count()) !== 6) return false;
        const code = (await cells.evaluateAll((els) => els.map((el) => el.value))).join('');
        return code === room.roomCode;
    }, '대기방 6자리 방 코드 확인 실패', { slot: 1 });
    await ctx.act.click(1, f1.getByRole('button', { name: '방코드 팝업 닫기' }), '방코드 닫기');

    await ctx.check(async () => {
        const disabled = await f1.getByRole('button', { name: '게임시작' }).isDisabled().catch(() => false);
        const reason = await f1.getByTestId('start-locked-reason').innerText().catch(() => '');
        return disabled && reason.includes('정원 5명이 모두 모여야 시작할 수 있습니다. (지금 1명)');
    }, '1명일 때 시작 잠김 문구 확인 실패', { slot: 1 });

    // 장면 2 · 방 코드·공개 목록 입장과 준비 부족 확인
    await ctx.scene(2);
    for (const n of [2, 3, 4]) {
        await ctx.act.joinByCode(n, room.roomCode);
    }
    await ctx.check(async () => {
        const disabled = await f1.getByRole('button', { name: '게임시작' }).isDisabled().catch(() => false);
        const reason = await f1.getByTestId('start-locked-reason').innerText().catch(() => '');
        return disabled && reason.includes('정원 5명이 모두 모여야 시작할 수 있습니다. (지금 4명)');
    }, '4명일 때 시작 잠김 문구 확인 실패', { slot: 1 });

    await ctx.act.joinPublicRoom(5, room.title);
    for (const n of [2, 3, 4]) {
        await ctx.act.ready(n);
    }
    await ctx.focus(1);
    await ctx.check(async () => {
        const disabled = await f1.getByRole('button', { name: '게임시작' }).isDisabled().catch(() => false);
        const reason = await f1.getByTestId('start-locked-reason').innerText().catch(() => '');
        return disabled && reason.includes('모두 준비해야 시작할 수 있습니다.');
    }, '미준비 인원이 있을 때 시작 잠김 문구 확인 실패', { slot: 1 });

    // 장면 3 · 방 설정 변경 후 준비 일괄 해제와 게임 시작
    await ctx.scene(3);
    await ctx.act.ready(5);
    await ctx.act.ready(1);
    await ctx.act.updateRoomSettings(1, { discussion: 120 });

    for (const n of [2, 3, 4, 5]) {
        const fn = ctx.slot(n).frame;
        await ctx.check(async () => {
            const readyVisible = await fn.getByRole('button', { name: '준비완료' }).isVisible().catch(() => false);
            // 12월 3일 개편으로 PC 자리의 '대기중' 글이 빠짐 — 준비한 자리 표시(data-ready)가 하나도 없는지로 확인함
            const readySeats = await fn.locator('[data-ready]').count().catch(() => -1);
            return readyVisible && readySeats === 0;
        }, `${n}번 준비 상태 일괄 해제 확인 실패`, { slot: n });
    }

    for (const n of [2, 3, 4, 5, 1]) {
        await ctx.act.ready(n);
    }
    const gameId = await ctx.act.startGame(1, ctx.story.roles);

    // 장면 4 · 역할 확인 10초와 채팅 잠금 확인 (10초 제한 안에 1번 잠금부터 바로 확인)
    await ctx.scene(4);
    const nick2 = ctx.slot(2).account.nickname;
    await ctx.act.inspectRoleReveal(1, { close: false });
    await ctx.check(async () => {
        const dlg = f1.getByRole('dialog', { name: '내 역할 보기' });
        const standing = await dlg.locator('[data-ingame-role-reveal-standing]').isVisible().catch(() => false);
        const text = await dlg.innerText().catch(() => '');
        return standing && text.includes('귀족') && text.includes('시민 진영') && !text.includes('동료') && !text.includes(nick2);
    }, '1번 역할 확인 창(스킨·귀족·시민 진영·타인 비공개) 확인 실패', { slot: 1 });

    await ctx.check(async () => {
        const hint = await f1.locator('aside[aria-label="채팅"]').innerText().catch(() => '');
        const title = await f1.getByRole('textbox', { name: '채팅 입력' }).getAttribute('title').catch(() => '');
        return hint.includes('역할 확인이 끝나면 채팅할 수 있습니다') || String(title).includes('역할 확인이 끝나면 채팅할 수 있습니다');
    }, '역할 확인 중 채팅 잠금 문구 확인 실패', { slot: 1 });
    await ctx.act.say(1, '아직 시작 전입니다', { expectBlocked: true });

    await ctx.act.inspectRoleReveal(2, { close: false });
    await ctx.check(async () => {
        const text = await ctx.slot(2).frame.getByRole('dialog', { name: '내 역할 보기' }).innerText().catch(() => '');
        return text.includes('광대');
    }, '2번 광대 배정 확인 실패', { slot: 2 });

    await ctx.beat(ctx.selfcheck ? 80 : 900);
    await advanceUntil(ctx, gameId, (g) => g.phase === 'DAY', '1일차 낮 진입 실패', { slot: 1 });
    await ctx.beat(ctx.selfcheck ? 60 : 700);
    await ctx.act.clearOverlays(allSlots);

    // 장면 5 · 1일차 낮 토론과 150자 글자 수 제한 확인
    await ctx.scene(5);
    await ctx.act.click(1, f1.getByRole('button', { name: new RegExp(`^${nick2.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`) }), `${nick2} 메뉴`);
    await ctx.check(async () => {
        const menu = f1.getByRole('menu', { name: '플레이어 행동' });
        const text = await menu.innerText().catch(() => '');
        return text.includes('토론 중입니다. 투표는 아직 열리지 않았습니다.');
    }, '토론 중 투표 미개시 문구 확인 실패', { slot: 1 });
    await f1.evaluate(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
    await f1.getByRole('menu', { name: '플레이어 행동' }).waitFor({ state: 'hidden', timeout: 5000 });

    await ctx.act.say(1, '첫날 낮입니다. 서로 이야기해 봅시다.');
    await ctx.check(async () => {
        const log3 = await ctx.slot(3).frame.getByRole('log', { name: '채팅 내역' }).innerText().catch(() => '');
        return log3.includes('첫날 낮입니다. 서로 이야기해 봅시다.');
    }, '1번 채팅이 3번 화면에 표시되지 않음', { slot: 3 });

    await ctx.act.say(3, '가'.repeat(151), { expectBlocked: true });
    await ctx.check(async () => {
        const alert = await ctx.slot(3).frame.locator('aside[aria-label="채팅"] [role="alert"]').innerText().catch(() => '');
        return alert.includes('150자');
    }, '151자 제한 안내 문구 확인 실패', { slot: 3 });

    await ctx.act.readyForVote(allSlots);
    await waitPhase(ctx, gameId, (g) => g.phase === 'DAY' && g.dayPhase === 'DAY_VOTE', '1일차 낮 투표 진입 실패', { slot: 1 });

    // 장면 6 · 1일차 낮 투표 현황·취소·변경 후 5초 자동 마감
    await ctx.scene(6);
    await ctx.act.voteCard(1, 4);
    await ctx.act.voteCard(2, 4);
    await ctx.act.voteCard(3, 5);

    await ctx.act.openVoteStatus(1);
    await ctx.check(async () => {
        const progress = await f1.getByTestId('vote-status-progress').innerText().catch(() => '');
        const dlgText = await f1.getByRole('dialog', { name: '투표 현황' }).innerText().catch(() => '');
        return progress.includes('3 / 5명 투표함') && !dlgText.includes(ctx.slot(4).account.nickname);
    }, '투표 현황(3 / 5명 투표함·투표 대상 비공개) 확인 실패', { slot: 1 });
    await ctx.act.closeVoteStatus(1);

    await ctx.act.cancelVoteCard(3, 5);
    await ctx.act.voteCard(3, 4);
    await ctx.act.voteCard(5, 4);
    await ctx.act.abstain(4);

    await ctx.check(async () => {
        const settleBtn = await f1.getByRole('button', { name: '낮 집계' }).count().catch(() => 0);
        return settleBtn === 0;
    }, '불필요한 낮 집계 단추가 보임', { slot: 1 });
    await waitPhase(ctx, gameId, (g) => g.phase === 'TRIBUNAL', '전원 투표 뒤 4번 재판 회부 실패', { slot: 4, timeoutMs: 15_000 });

    // 장면 7 · 1일차 재판과 유죄 처형
    await ctx.scene(7);
    const f4 = ctx.slot(4).frame;
    await ctx.check(async () => {
        const dlg = f4.getByRole('dialog', { name: '재판', exact: true });
        const text = await dlg.innerText().catch(() => '');
        const guiltyCnt = await dlg.getByRole('button', { name: '유죄', exact: true }).count().catch(() => 0);
        return text.includes('당신은 피고인입니다. 투표할 수 없습니다.') && guiltyCnt === 0;
    }, '피고(4번) 재판 투표 불가 문구 확인 실패', { slot: 4 });

    await ctx.focus(1);
    await ctx.check(async () => {
        const dlg = f1.getByRole('dialog', { name: '재판', exact: true });
        return (await dlg.getByRole('button', { name: '유죄', exact: true }).isVisible().catch(() => false))
            && (await dlg.getByRole('button', { name: '무죄', exact: true }).isVisible().catch(() => false));
    }, '1번 재판 유죄·무죄 단추 확인 실패', { slot: 1 });

    await ctx.act.tribunalSay(4, '저는 광대가 아니라 선량한 귀족입니다!');
    await ctx.act.tribunalSay(1, '의심이 남으니 이번엔 유죄로 가시죠.');
    for (const n of [1, 2, 3, 5]) {
        await ctx.act.tribunalVote(n, 'GUILTY');
    }

    await waitPhase(ctx, gameId, (g) => g.phase === 'NIGHT', '1일차 처형 뒤 밤 진입 실패', { slot: 1, timeoutMs: 25_000 });
    await ctx.beat(ctx.selfcheck ? 80 : 1000);
    await ctx.act.clearOverlays(allSlots, { keepWatching: true });
    ctx.syncPlayersFromGame(await ctx.e2e.game(gameId));

    // 장면 8 · 1일차 밤 채팅 구분과 광대(2번)가 5번 암살
    await ctx.scene(8);
    await ctx.focus(1);
    await ctx.check(async () => {
        const closedMsg = await f1.locator('[data-night-chat-closed]').innerText().catch(() => '');
        return closedMsg.includes('밤에는 귀족이 채팅을 쓸 수 없습니다');
    }, '밤 귀족 채팅 잠금 문구 확인 실패', { slot: 1 });
    await ctx.act.say(1, '밤에는 말을 못 하나요', { expectBlocked: true });

    await ctx.focus(4);
    // 12월 3일 채팅 개편으로 '죽은 사람끼리' 표시가 없어짐(e2e A06-E-043과 같음) — 표시가 없고 입력칸을 쓸 수 있는지 확인함
    await ctx.check(async () => {
        const badges = await f4.locator('[data-dead-chat-badge]').count().catch(() => -1);
        const canType = await f4.getByRole('textbox', { name: '채팅 입력' }).isEnabled().catch(() => false);
        return badges === 0 && canType;
    }, '사망자 채팅(표시 없음·입력칸 있음) 확인 실패', { slot: 4 });
    await ctx.act.say(4, '억울하게 처형됐네요. 지켜보겠습니다.');

    await ctx.focus(2);
    await ctx.check(async () => {
        const f2 = ctx.slot(2).frame;
        const killOverlay = await f2.locator('[data-ingame-night-success-kill]').count().catch(() => 0);
        const waitText = await f2.getByText('진행을 기다리는 중입니다').count().catch(() => 0);
        return killOverlay === 0 && waitText === 0;
    }, '밤 중 암살 영상 또는 대기 창이 잘못 뜸', { slot: 2 });

    await ctx.act.nightAct(2, 5, '암살');
    await waitPhase(ctx, gameId, (g) => g.phase === 'DAY' && g.dayIndex === 2, '2일차 아침 진입 실패', { slot: 1, timeoutMs: 20_000 });

    // 장면 9 · 2일차 암살 연출 확인 뒤 광대(2번) 처형으로 시민 승
    await ctx.scene(9);
    const nick5 = ctx.slot(5).account.nickname;
    await ctx.check(async () => {
        const msg = await f1.locator('[data-ingame-dawn-report-message], [data-ingame-dawn-report="KILLED"] p').first().innerText().catch(() => '');
        return msg.includes('살해당했습니다') && msg.includes(nick5) && !msg.includes('귀족');
    }, '2일차 아침 5번 살해 연출 문구 확인 실패', { slot: 1 });

    await ctx.beat(ctx.selfcheck ? 80 : 1800);
    await passDawnKill(ctx, allSlots);
    ctx.syncPlayersFromGame(await ctx.e2e.game(gameId));

    await ctx.act.readyForVote([1, 2, 3]);
    await waitPhase(ctx, gameId, (g) => g.phase === 'DAY' && g.dayPhase === 'DAY_VOTE', '2일차 낮 투표 진입 실패', { slot: 1 });
    await ctx.act.voteCard(1, 2);
    await ctx.act.voteCard(3, 2);
    await ctx.act.abstain(2);

    await waitPhase(ctx, gameId, (g) => g.phase === 'TRIBUNAL', '2일차 광대(2번) 재판 진입 실패', { slot: 1, timeoutMs: 15_000 });
    await ctx.focus(1);
    await ctx.check(async () => {
        const guiltyBtn = f1.getByRole('dialog', { name: '재판', exact: true }).getByRole('button', { name: '유죄', exact: true });
        return (await guiltyBtn.isVisible().catch(() => false)) && (await guiltyBtn.isEnabled().catch(() => false));
    }, '2일차 재판 투표 단추 재활성화 확인 실패', { slot: 1 });

    await ctx.act.tribunalVote(1, 'GUILTY');
    await ctx.act.tribunalVote(3, 'GUILTY');

    await waitPhase(ctx, gameId, (g) => g.phase === 'ENDED', '광대 처형 후 시민 승 판 끝 실패', { slot: 1, timeoutMs: 25_000 });
    ctx.syncPlayersFromGame(await ctx.e2e.game(gameId));

    // 장면 10 · 결과 화면 확인 뒤 3번 먼저·1번 나중 같은 방 복귀
    await ctx.scene(10);
    await f1.waitForURL(/\/gameresult/, { timeout: 25_000 });
    const skip1 = f1.getByRole('button', { name: '건너뛰기' });
    await ctx.check(async () => {
        if (await skip1.isVisible().catch(() => false)) await skip1.evaluate((el) => el.click()).catch(() => {});
        return f1.getByRole('region', { name: '가면무도회 참가자 정체' }).isVisible().catch(() => false);
    }, '1번 결과 화면 표시 실패', { slot: 1, timeoutMs: 30_000 });

    await ctx.check(async () => {
        const winText = await f1.getByText('시민 진영 승리', { exact: true }).isVisible().catch(() => false);
        const mvpCount = await f1.getByText(/MVP/i).count().catch(() => 0);
        const goldText = await f1.getByTestId('game-result-gold-reward').innerText().catch(() => '');
        const leftSec = Number(await f1.getByTestId('result-close-timer').getAttribute('data-seconds-left').catch(() => '0'));
        return winText && mvpCount === 0 && goldText.includes('+1골드') && leftSec >= 1 && leftSec <= 180;
    }, '결과 화면(시민 승·MVP 없음·+1골드·180초 타이머) 확인 실패', { slot: 1 });

    // 3번 손님이 먼저 대기방으로 돌아가 방장 자리가 비워져 있는지 확인
    await ctx.act.returnToRoom(3);
    const f3 = ctx.slot(3).frame;
    await ctx.check(async () => {
        const reserved = await f3.getByTestId('matching-reserved-host-slot').count().catch(() => 0);
        const r3 = await ctx.e2e.roomOf(ctx.slot(3).account.uuid);
        return reserved === 1 && r3?.roomCode === room.roomCode;
    }, '손님 먼저 복귀 시 비워 둔 방장 자리·같은 방 코드 확인 실패', { slot: 3 });

    for (const n of [4, 5, 2]) {
        await ctx.act.returnToRoom(n);
    }

    // 원래 방장 1번이 나중에 돌아와 방장 권한을 되찾고 다음 판 준비 가능한지 확인
    await ctx.act.returnToRoom(1);
    await ctx.check(async () => {
        const startVis = await f1.getByRole('button', { name: '게임시작' }).isVisible().catch(() => false);
        const reserved = await f1.getByTestId('matching-reserved-host-slot').count().catch(() => 0);
        const r1 = await ctx.e2e.roomOf(ctx.slot(1).account.uuid);
        return startVis && reserved === 0 && r1?.hostUuid === ctx.slot(1).account.uuid;
    }, '원래 방장 복귀 및 방장 자리 회수 확인 실패', { slot: 1 });

    for (const n of allSlots) {
        await ctx.act.ready(n);
    }
    await ctx.check(
        async () => f1.getByRole('button', { name: '게임시작' }).isEnabled().catch(() => false),
        '복귀한 대기방에서 다음 판 시작 가능 상태 확인 실패',
        { slot: 1 },
    );
    await wait(ctx.selfcheck ? 50 : 600);
};
