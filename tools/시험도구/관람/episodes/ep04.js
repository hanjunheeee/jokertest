'use strict';

// 4편(8인 경비원 조사·광대 의견 불일치·투표 동점) 관람 실행 파일
// director.js가 스토리 04 실행 때 부름 — 장면 1~5 순서대로 실제 PC 화면 조작과 검증

// 스토리 역할표와 서버 판 배정 일치 여부 확인 — 어긋난 역할로 뒤 장면이 꼬이는 것 막기
function checkRolesMatch(ctx, game, expectedRoles) {
    const byUuid = new Map(game.players.map((p) => [p.uuid, p.role]));
    for (const [slotKey, wantRole] of Object.entries(expectedRoles)) {
        const slotNo = Number(slotKey);
        const got = byUuid.get(ctx.slot(slotNo).account.uuid);
        if (got !== wantRole) return `${slotNo}번 역할 불일치 (기대 ${wantRole}, 실제 ${got})`;
    }
    return null;
}

// 카드 이름판이 가운데 채팅 창에 가리지 않는지 중심·양끝 좌표로 검사
async function expectNoOverlapWithChat(frame) {
    return frame.evaluate(() => {
        const chat = document.querySelector('aside[aria-label="채팅"]');
        const plates = [...document.querySelectorAll('[data-ingame-nameplate-band]')];
        if (plates.length === 0) return '이름표 없음';
        for (const plate of plates) {
            const r = plate.getBoundingClientRect();
            if (r.width <= 0 || r.height <= 0) return `이름표 크기 없음: ${plate.textContent}`;
            if (r.left < -1 || r.top < -1 || r.right > window.innerWidth + 1 || r.bottom > window.innerHeight + 1) {
                return `이름표 화면 이탈: ${plate.textContent}`;
            }
            if (!chat) continue;
            const y = r.top + r.height / 2;
            for (const x of [r.left + r.width * 0.2, r.left + r.width / 2, r.right - r.width * 0.2]) {
                const stack = document.elementsFromPoint(x, y);
                const chatIdx = stack.findIndex((el) => el === chat || chat.contains(el));
                const plateIdx = stack.findIndex((el) => el === plate || plate.contains(el));
                if (chatIdx >= 0 && (plateIdx < 0 || chatIdx < plateIdx)) {
                    return `이름표가 채팅 창에 가림: ${plate.textContent}`;
                }
            }
        }
        return null;
    });
}

// 짧은 간격으로 서버 판 상태를 읽어 조건이 맞을 때까지 대기
async function waitGame(ctx, gameId, predicate, errorMsg, timeoutMs = 20_000) {
    let latest = null;
    await ctx.check(async () => {
        latest = await ctx.e2e.game(gameId);
        return Boolean(latest && predicate(latest));
    }, errorMsg, { timeoutMs });
    return latest;
}

// 조건이 맞지 않을 때만 e2e.advance를 눌러 5초 자동 마감과 겹쳐 두 번 넘어가지 않게 막기
async function advanceUntil(ctx, gameId, predicate, errorMsg, { maxSteps = 8, stepWaitMs = 350 } = {}) {
    for (let step = 0; step < maxSteps; step += 1) {
        const g = await ctx.e2e.game(gameId);
        if (g && predicate(g)) return g;
        await ctx.e2e.advance(gameId);
        await ctx.beat(stepWaitMs);
        const after = await ctx.e2e.game(gameId);
        if (after && predicate(after)) return after;
    }
    const last = await ctx.e2e.game(gameId);
    await ctx.check(Boolean(last && predicate(last)), `${errorMsg} (마지막 상태: ${last?.phase}/${last?.dayIndex}/${last?.nightTurnRole ?? last?.dayPhase})`);
    return last;
}

// 처형 뒤 추방 영상·문구 연출이 끝날 때까지 건너뛰기/클릭으로 넘기고 덮개 정리
async function passExpulsionAndOverlays(ctx, slots) {
    for (const n of slots) {
        const frame = ctx.slot(n).frame;
        await ctx.check(async () => {
            const exp = frame.locator('[data-ingame-tribunal-expulsion]').last();
            if ((await exp.count()) > 0 && await exp.isVisible().catch(() => false)) {
                const skip = exp.getByRole('button', { name: '건너뛰기' });
                if (await skip.isVisible().catch(() => false)) await skip.evaluate((el) => el.click()).catch(() => {});
                else await exp.evaluate((el) => el.click()).catch(() => {});
                return false;
            }
            return true;
        }, `${n}번 처형 추방 연출 종료 대기`, { slot: n, timeoutMs: 35_000 });
    }
    await ctx.act.clearOverlays(slots, { keepWatching: true, quietDawn: true });
}

// 결과 화면 인트로 영상이 끝나고 참가자 정체 결과판이 뜰 때까지 대기
async function waitResultBoard(ctx, slots) {
    await passExpulsionAndOverlays(ctx, slots);
    for (const n of slots) {
        const frame = ctx.slot(n).frame;
        await ctx.check(async () => {
            const url = frame.url();
            if (!/\/gameresult/.test(url)) return false;
            const skip = frame.locator('[data-game-result-intro] button', { hasText: '건너뛰기' });
            if (await skip.isVisible().catch(() => false)) await skip.evaluate((el) => el.click()).catch(() => {});
            return await frame.locator('[aria-label="가면무도회 참가자 정체"]').isVisible().catch(() => false);
        }, `${n}번 결과 화면 진입 대기`, { slot: n, timeoutMs: 40_000 });
    }
}

// 2·3번(광대) 역할 확인 창과 보드 카드의 '동료' 배지를 함께 확인
async function verifyJokerAllies(ctx, slotNo, partnerSlotNo) {
    const partnerNick = ctx.slot(partnerSlotNo).account.nickname;
    const frame = ctx.slot(slotNo).frame;
    await ctx.focus(slotNo, `${slotNo}번(광대) 역할 창과 동료 배지 확인`);
    await ctx.act.inspectRoleReveal(slotNo, { close: false });

    const reveal = frame.getByRole('dialog', { name: '내 역할 보기' });
    await ctx.check(async () => {
        const visible = await reveal.isVisible().catch(() => false);
        if (!visible) return false;
        const text = await reveal.innerText().catch(() => '');
        return text.includes('동료 광대') && text.includes(partnerNick);
    }, `${slotNo}번 역할 확인 창에 동료 광대(${partnerNick}) 표시 없음`, { slot: slotNo });

    const cardAlly = frame.locator(`[data-ingame-player-nickname="${partnerNick}"] [data-ingame-ally-badge="동료 광대"]`);
    await ctx.check(async () => (await cardAlly.innerText().catch(() => '')).trim() === '동료',
        `${slotNo}번 화면 보드 카드(${partnerNick})에 '동료' 배지 없음`, { slot: slotNo });
}

// 낮 투표로 넘겨 지정한 피고 후보를 재판에 세우고 유죄로 처형함
async function executeCandidate(ctx, gameId, aliveSlots, targetSlot, reasonText) {
    await ctx.act.readyForVote(aliveSlots);
    await advanceUntil(ctx, gameId, (g) => g.phase === 'DAY' && g.dayPhase === 'DAY_VOTE', '낮 투표 전환');

    for (const v of aliveSlots) {
        if (v === targetSlot) await ctx.act.abstain(v);
        else await ctx.act.voteCard(v, targetSlot);
    }

    const tribunal = await advanceUntil(ctx, gameId, (g) => g.phase === 'TRIBUNAL', `${targetSlot}번 재판 진입`);
    await ctx.check(
        tribunal.tribunal?.defendantUuid === ctx.slot(targetSlot).account.uuid,
        `${targetSlot}번이 재판 피고로 올라가지 않음`,
        { slot: targetSlot },
    );

    if (reasonText) await ctx.act.tribunalSay(5, reasonText);
    for (const v of aliveSlots) {
        if (v !== targetSlot) await ctx.act.tribunalVote(v, 'GUILTY');
    }

    const after = await advanceUntil(ctx, gameId, (g) => g.phase !== 'TRIBUNAL', `${targetSlot}번 재판 판정`);
    ctx.syncPlayersFromGame(after);
    return after;
}

module.exports = async function runEpisode(ctx) {
    const allSlots = ctx.slots(1, 8);
    await ctx.act.loginAll(allSlots);

    // 장면 1 · 8인 자동 시작과 동료 광대 배지 확인
    await ctx.scene(1);
    const room = await ctx.act.createRoom(1, ctx.story.roomSettings);
    for (const s of ctx.slots(2, 8)) await ctx.act.joinByCode(s, room.roomCode);
    for (const s of allSlots) await ctx.act.ready(s);

    const gameId = await ctx.act.startGame(1, ctx.story.roles);
    const initGame = await waitGame(ctx, gameId, (g) => g.players.length === 8, '8인 게임 시작');
    ctx.syncPlayersFromGame(initGame);

    const roleErr = checkRolesMatch(ctx, initGame, ctx.story.roles);
    await ctx.check(!roleErr, roleErr || '역할 배정 확인');

    await verifyJokerAllies(ctx, 2, 3);
    await verifyJokerAllies(ctx, 3, 2);

    await advanceUntil(ctx, gameId, (g) => g.phase === 'DAY' && g.dayIndex === 1, '1일차 낮 진입');
    await ctx.act.clearOverlays(allSlots);

    // 덮개 닫힌 첫 낮 보드에서도 서로의 '동료' 배지 재확인
    const nick3 = ctx.slot(3).account.nickname;
    await ctx.check(
        async () => (await ctx.slot(2).frame.locator(`[data-ingame-player-nickname="${nick3}"] [data-ingame-ally-badge]`).innerText().catch(() => '')).trim() === '동료',
        '1일차 낮 보드에서 2번의 동료 배지 미표시',
        { slot: 2 },
    );

    // 장면 2 · 1일차 낮 투표 최다 득표 동점(3 대 3, 기권 2)
    await ctx.scene(2);
    await ctx.act.readyForVote(allSlots);
    await advanceUntil(ctx, gameId, (g) => g.phase === 'DAY' && g.dayPhase === 'DAY_VOTE', '1일차 낮 투표 진입');

    for (const v of [1, 2, 4]) await ctx.act.voteCard(v, 6);
    for (const v of [3, 5, 8]) await ctx.act.voteCard(v, 7);
    await ctx.act.abstain(6);
    await ctx.act.abstain(7);

    await advanceUntil(ctx, gameId, (g) => g.phase === 'NIGHT' && g.dayIndex === 1, '동점 후 1일차 밤 진입');

    await ctx.focus(1, '동점 투표 — 재판 없이 밤 진입 문구 확인');
    const frame1 = ctx.slot(1).frame;
    await ctx.check(async () => {
        const notice = frame1.locator('[data-ingame-phase-entrance="NIGHT"]');
        const text = await notice.innerText().catch(() => '');
        return text.includes('최다 득표가 동점이라 재판이 열리지 않았습니다');
    }, '동점 밤 안내 문구 미표시', { slot: 1 });
    await ctx.check(
        async () => (await frame1.locator('[data-ingame-tribunal-presentation]').count()) === 0
            && (await frame1.getByRole('dialog', { name: '재판' }).count()) === 0,
        '동점인데 재판 창이 열림',
        { slot: 1 },
    );

    await ctx.act.clearOverlays(allSlots);

    // 장면 3 · 1일차 밤 광대 의견 불일치 + 경비원 단독 조사
    await ctx.scene(3);
    await advanceUntil(ctx, gameId, (g) => g.phase === 'NIGHT' && g.nightTurnRole === 'JOKER', '1일차 밤 광대 차례');
    await ctx.act.clearOverlays([1, 2, 3]);
    await ctx.focus(2, '광대(2·3번) 밤 채팅 후 서로 다른 대상 암살 지목');
    await ctx.act.say(2, '나는 6번 쪽이 의심스러워');
    await ctx.act.say(3, '나는 7번을 노릴게');

    // 동료(3번)에게만 닿고 귀족(1번) 화면엔 광대 밤 채팅이 새지 않는지 확인
    await ctx.check(
        async () => (await ctx.slot(3).frame.locator('[aria-label="채팅 내역"]').innerText().catch(() => '')).includes('나는 6번 쪽이 의심스러워'),
        '동료 광대(3번)에게 광대 밤 채팅 미도달',
        { slot: 3 },
    );
    await ctx.check(async () => {
        const log1 = frame1.locator('[aria-label="채팅 내역"]');
        if ((await log1.count()) === 0) return false;
        const text = await log1.innerText().catch(() => '');
        return !text.includes('나는 6번 쪽이 의심스러워');
    }, '귀족(1번)에게 광대 밤 채팅 노출', { slot: 1 });

    await ctx.act.nightAct(2, 6, '암살');
    await ctx.act.nightAct(3, 7, '암살');

    await advanceUntil(ctx, gameId, (g) => g.phase === 'NIGHT' && g.nightTurnRole === 'DOCTOR', '의사 차례 전환');
    await ctx.focus(4, '의사(4번) 1일차 밤 보호 건너뛰기');
    await ctx.act.clearOverlays([4]);
    const skip4 = ctx.slot(4).frame.locator('[data-ingame-phase-action="nightSkip"]');
    await ctx.check(async () => await skip4.isEnabled().catch(() => false), '의사 건너뛰기 단추 활성화 대기', { slot: 4 });
    await ctx.act.click(4, skip4, '의사 밤 건너뛰기');

    await advanceUntil(ctx, gameId, (g) => g.phase === 'NIGHT' && g.nightTurnRole === 'GUARD', '경비원 차례 전환');
    await ctx.focus(5, '경비원(5번) 2번(광대) 조사');
    await ctx.act.clearOverlays([5]);
    await ctx.act.nightAct(5, 2, '조사');

    // 밤이 끝나면 낮 시작 글 창(QUIET) 뒤에 경비원(5번) 본인에게만 조사 결과 창이 열림(InGamePage.jsx hold 조건)
    await advanceUntil(ctx, gameId, (g) => g.phase === 'DAY' && g.dayIndex === 2, '2일차 낮 진입');

    const nick2 = ctx.slot(2).account.nickname;
    const frame5 = ctx.slot(5).frame;
    await ctx.focus(5, '경비원(5번) 화면에만 2번 조사 결과("광대") 노출 확인');
    await ctx.check(async () => {
        const quietBtn = frame5.locator('[data-ingame-dawn-report="QUIET"]').getByRole('button', { name: '확인', exact: true });
        if (await quietBtn.isVisible().catch(() => false)) await quietBtn.evaluate((el) => el.click()).catch(() => {});
        const priv = frame5.locator('[data-ingame-night-private-result="INVESTIGATE"]');
        if (!(await priv.getByRole('dialog').isVisible().catch(() => false))) return false;
        const text = await priv.innerText().catch(() => '');
        return text.includes(nick2) && text.includes('광대');
    }, '경비원(5번) 조사 결과 창("광대") 미표시', { slot: 5 });
    await ctx.beat(1200);

    // 조사당한 2번 창에서는 아침 안내를 닫아도 조사 알림이나 개인 결과 창이 안 뜨는지 확인
    await ctx.act.clearOverlays([2], { quietDawn: true });
    await ctx.check(async () => {
        const frame2 = ctx.slot(2).frame;
        return (await frame2.locator('[data-ingame-night-private-result]').count()) === 0
            && !(await frame2.locator('body').innerText().catch(() => '')).includes('조사 결과');
    }, '조사당한 2번 창에 조사 결과 알림이 노출됨', { slot: 2 });

    // 장면 4 · 2일차 조용한 밤·새로고침·로비 이동 방어
    await ctx.scene(4);
    await ctx.focus(6, '2일차 조용한 밤("지난밤 아무 일도 일어나지 않았습니다") 확인');
    const frame6 = ctx.slot(6).frame;
    await ctx.check(async () => {
        const quiet = frame6.locator('[data-ingame-dawn-report="QUIET"]');
        return (await quiet.innerText().catch(() => '')).includes('지난밤 아무 일도 일어나지 않았습니다');
    }, '2일차 조용한 밤 안내 미표시', { slot: 6 });

    const day2Game = await ctx.e2e.game(gameId);
    await ctx.check(day2Game.players.every((p) => p.alive === true), '광대 의견 불일치인데 사망자가 발생함');

    await ctx.act.clearOverlays(allSlots, { quietDawn: true });
    await ctx.act.readyForVote(allSlots);
    await advanceUntil(ctx, gameId, (g) => g.phase === 'DAY' && g.dayPhase === 'DAY_VOTE', '2일차 낮 투표 전환');

    // 낮 투표 중 새로고침해도 역할 창이 저절로 안 떠 투표 단추를 안 가리고, '내 역할 보기' 단추로 재확인
    await ctx.focus(6, '2일차 낮 투표 중 6번 새로고침 — 역할 창 미재등장 및 내 역할 보기');
    await ctx.act.reload(6);
    await ctx.check(async () => (await frame6.locator('[data-ingame-player-nickname]').count()) === 8, '새로고침 뒤 보드 미복구', { slot: 6 });
    await ctx.check(
        async () => (await frame6.getByRole('dialog', { name: '내 역할 보기' }).count()) === 0
            && await frame6.getByRole('button', { name: '기권' }).isVisible().catch(() => false),
        '새로고침 뒤 역할 창이 자동으로 떠서 투표 단추를 가림',
        { slot: 6 },
    );

    const reopenBtn = frame6.getByRole('button', { name: '내 역할 보기' });
    await ctx.act.click(6, reopenBtn, '내 역할 보기 다시 열기');
    const reveal6 = frame6.getByRole('dialog', { name: '내 역할 보기' });
    await ctx.check(
        async () => (await reveal6.innerText().catch(() => '')).includes('귀족'),
        '내 역할 보기 창에 귀족 미표시',
        { slot: 6 },
    );
    await ctx.act.click(6, reveal6.getByRole('button', { name: '확인' }), '내 역할 보기 닫기');

    // 주소창 /lobby 이동 시도 시 로비 입장 정리가 /ingame으로 되돌려 보내는지 확인
    await ctx.focus(6, '6번 /lobby 주소 이동 시도 — /ingame 자동 복귀 확인');
    await ctx.act.goto(6, '/lobby');
    await ctx.check(
        async () => /\/ingame/.test(frame6.url()) && (await frame6.locator('[data-ingame-player-nickname]').count()) === 8,
        '/lobby 이동 후 /ingame 복귀 실패',
        { slot: 6, timeoutMs: 15_000 },
    );
    await ctx.act.clearOverlays([6]);
    const layoutErr = await expectNoOverlapWithChat(frame6);
    await ctx.check(!layoutErr, layoutErr || '8인 보드 이름표 배치 확인', { slot: 6 });

    // 장면 5 · 경비원 조사 공유로 광대 2·3번 차례로 처형 → 시민 진영 승리
    await ctx.scene(5);
    await ctx.focus(5, '경비원(5번) 조사 결과 공유 후 2번(광대) 처형');
    await ctx.act.say(5, `${nick2} 님이 광대입니다! 투표합시다.`);
    await executeCandidate(ctx, gameId, allSlots, 2, '경비원 조사 결과 2번이 광대입니다, 유죄!');
    await passExpulsionAndOverlays(ctx, allSlots);

    // 2일차 밤 넘겨 3일차 낮으로 이동
    await advanceUntil(ctx, gameId, (g) => g.phase === 'DAY' && g.dayIndex === 3, '3일차 낮 진입');
    await ctx.act.clearOverlays(allSlots, { quietDawn: true });

    await ctx.focus(5, '3일차 남은 광대(3번) 처형으로 시민 진영 승리');
    const aliveDay3 = [1, 3, 4, 5, 6, 7, 8];
    const endGame = await executeCandidate(ctx, gameId, aliveDay3, 3, '남은 광대 3번도 처형합시다!');
    await ctx.check(endGame.phase === 'ENDED' && endGame.winResult?.winner === 'CITIZEN', '시민 진영 승리로 종료되지 않음');

    await waitResultBoard(ctx, allSlots);
    await ctx.focus(5, '결과 화면 "시민 진영 승리" 확인');
    await ctx.check(
        async () => (await frame5.locator('[aria-label="가면무도회 참가자 정체"]').innerText().catch(() => '')).includes('시민 진영 승리'),
        '결과 화면에 시민 진영 승리 문구 미표시',
        { slot: 5 },
    );
};
