'use strict';

// 6편(10인 마녀사냥꾼 풀파티) 관람 실행 파일
// director.js가 스토리 06 실행 때 부름 — 첫 밤 건너뜀·둘째 밤 시체 확인·결과 화면 검사

// 스토리 역할표와 서버 배정 결과 일치 여부 확인 — 10인 구성 틀어짐 막기
function checkRolesMatch(ctx, game, expectedRoles) {
    const byUuid = new Map(game.players.map((p) => [p.uuid, p.role]));
    for (const [slotKey, wantRole] of Object.entries(expectedRoles)) {
        const slotNo = Number(slotKey);
        const got = byUuid.get(ctx.slot(slotNo).account.uuid);
        if (got !== wantRole) return `${slotNo}번 역할 불일치 (기대 ${wantRole}, 실제 ${got})`;
    }
    return null;
}

// 10인 카드 이름표가 채팅 창과 화면 끝에 가리지 않는지 검사
async function expectTenCardsReadable(frame) {
    return frame.evaluate(() => {
        const cards = document.querySelectorAll('[data-ingame-player-nickname]');
        if (cards.length !== 10) return `카드 수 불일치: ${cards.length}`;
        const chat = document.querySelector('aside[aria-label="채팅"]');
        const plates = [...document.querySelectorAll('[data-ingame-nameplate-plain]')];
        if (plates.length !== 10) return `이름표 수 불일치: ${plates.length}`;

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

// 서버 판 요약이 목표 조건을 만족할 때까지 대기
async function waitGame(ctx, gameId, predicate, errorMsg, timeoutMs = 20_000) {
    let latest = null;
    await ctx.check(async () => {
        latest = await ctx.e2e.game(gameId);
        return Boolean(latest && predicate(latest));
    }, errorMsg, { timeoutMs });
    return latest;
}

// 목표 상태 전이면 단계만 한 번 넘겨 5초 자동 마감과 겹치는 것 막기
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

// 밤 차례 안내가 화면에 뜰 때마다 기록해 첫 밤 마녀사냥꾼 차례가 아예 안 열렸는지 확인
async function watchNightTurnOverlay(frame) {
    await frame.evaluate(() => {
        window.__ep06NightTurns = [];
        let last = null;
        const scan = () => {
            const role = document.querySelector('[data-night-turn-role]')?.getAttribute('data-night-turn-role') ?? null;
            if (role && role !== last) window.__ep06NightTurns.push(role);
            last = role;
        };
        if (!window.__ep06NightObserver) {
            window.__ep06NightObserver = new MutationObserver(scan);
            window.__ep06NightObserver.observe(document.body, {
                childList: true,
                subtree: true,
                attributes: true,
                attributeFilter: ['data-night-turn-role'],
            });
        }
        scan();
    });
}

// 살해 영상·조용한 밤 창·단계 전환 안내 닫기 — 7번 암살 연출 뒤 보드 복구용
async function passDawnAndOverlays(ctx, slots) {
    for (const n of slots) {
        const frame = ctx.slot(n).frame;
        await ctx.check(async () => {
            const skip = frame.locator('[data-ingame-night-success-kill]').getByRole('button', { name: '건너뛰기' });
            if (await skip.isVisible().catch(() => false)) await skip.evaluate((el) => el.click()).catch(() => {});
            const killedConfirm = frame.locator('[data-ingame-dawn-report="KILLED"]').getByRole('button', { name: '확인', exact: true });
            if (await killedConfirm.isVisible().catch(() => false)) await killedConfirm.evaluate((el) => el.click()).catch(() => {});
            return (await frame.locator('[data-ingame-night-success-kill], [data-ingame-dawn-report="KILLED"]').count()) === 0;
        }, `${n}번 낮 시작 살해 연출 종료 대기`, { slot: n, timeoutMs: 35_000 });
    }
    await ctx.act.clearOverlays(slots, { keepWatching: true, quietDawn: true });
}

// 처형 추방 연출을 넘기고 덮개 정리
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

// 결과 화면 인트로 영상을 건너뛰거나 끝까지 기다려 참가자 정체 결과판 열기
async function waitResultBoard(ctx, slots) {
    await passExpulsionAndOverlays(ctx, slots);
    for (const n of slots) {
        const frame = ctx.slot(n).frame;
        await ctx.check(async () => {
            if (!/\/gameresult/.test(frame.url())) return false;
            const skip = frame.locator('[data-game-result-intro] button', { hasText: '건너뛰기' });
            if (await skip.isVisible().catch(() => false)) await skip.evaluate((el) => el.click()).catch(() => {});
            return await frame.locator('[aria-label="가면무도회 참가자 정체"]').isVisible().catch(() => false);
        }, `${n}번 결과 화면 진입 대기`, { slot: n, timeoutMs: 40_000 });
    }
}

// 낮 투표로 후보를 재판에 올리고 유죄 판결로 처형함
async function executeCandidate(ctx, gameId, aliveSlots, targetSlot, reasonText, speakerSlot = 1) {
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

    if (reasonText) await ctx.act.tribunalSay(speakerSlot, reasonText);
    for (const v of aliveSlots) {
        if (v !== targetSlot) await ctx.act.tribunalVote(v, 'GUILTY');
    }

    const after = await advanceUntil(ctx, gameId, (g) => g.phase !== 'TRIBUNAL', `${targetSlot}번 재판 판정`);
    ctx.syncPlayersFromGame(after);
    return after;
}

module.exports = async function runEpisode(ctx) {
    const allSlots = ctx.slots(1, 10);
    await ctx.act.loginAll(allSlots);

    // 장면 1 · 10인 풀파티 시작과 10장 카드 배치 확인
    await ctx.scene(1);
    const room = await ctx.act.createRoom(1, ctx.story.roomSettings);
    for (const s of ctx.slots(2, 10)) await ctx.act.joinByCode(s, room.roomCode);
    for (const s of allSlots) await ctx.act.ready(s);

    const gameId = await ctx.act.startGame(1, ctx.story.roles);
    const initGame = await waitGame(ctx, gameId, (g) => g.players.length === 10, '10인 게임 시작');
    ctx.syncPlayersFromGame(initGame);

    const roleErr = checkRolesMatch(ctx, initGame, ctx.story.roles);
    await ctx.check(!roleErr, roleErr || '10인 역할 배정 확인');

    await advanceUntil(ctx, gameId, (g) => g.phase === 'DAY' && g.dayIndex === 1, '1일차 낮 진입');
    await ctx.act.clearOverlays(allSlots);

    await ctx.focus(1, '10장 카드 배치와 이름판 가림 없음 확인');
    const frame1 = ctx.slot(1).frame;
    const layoutErr = await expectTenCardsReadable(frame1);
    await ctx.check(!layoutErr, layoutErr || '10장 카드 배치 확인', { slot: 1 });

    // 장면 2 · 1일차 전원 미투표 마감과 첫 밤 마녀사냥꾼 건너뜀
    await ctx.scene(2);
    await ctx.act.readyForVote(allSlots);
    await advanceUntil(ctx, gameId, (g) => g.phase === 'DAY' && g.dayPhase === 'DAY_VOTE', '1일차 낮 투표 전환');

    // 아무도 투표하지 않고 마감해 전원 기권 판정 확인
    await advanceUntil(ctx, gameId, (g) => g.phase === 'NIGHT' && g.dayIndex === 1, '전원 미투표 후 1일차 밤 진입');

    const frame6 = ctx.slot(6).frame;
    await ctx.focus(6, '전원 기권 안내 확인 및 첫 밤 마녀사냥꾼(6번) 차례 감시 시작');
    await ctx.check(async () => {
        const text = await frame6.locator('[data-ingame-phase-entrance="NIGHT"]').innerText().catch(() => '');
        return text.includes('모두 기권하여 재판이 열리지 않았습니다');
    }, '전원 기권 밤 안내 문구 미표시', { slot: 6 });
    await ctx.check(
        async () => (await frame6.locator('[data-ingame-tribunal-presentation]').count()) === 0
            && (await frame6.getByRole('dialog', { name: '재판' }).count()) === 0,
        '전원 기권인데 재판 창이 열림',
        { slot: 6 },
    );

    await watchNightTurnOverlay(frame6);
    await ctx.act.clearOverlays(allSlots);

    await advanceUntil(ctx, gameId, (g) => g.phase === 'NIGHT' && g.nightTurnRole === 'JOKER', '1일차 밤 광대 차례');
    await ctx.act.clearOverlays([2, 3]);
    await ctx.focus(2, '1일차 밤 광대(2·3번) 7번 암살 지목');
    await ctx.act.nightAct(2, 7, '암살');
    await ctx.act.nightAct(3, 7, '암살');

    await advanceUntil(ctx, gameId, (g) => g.phase === 'NIGHT' && g.nightTurnRole === 'DOCTOR', '의사 차례');
    await ctx.focus(4, '1일차 밤 의사(4번) 8번 보호');
    await ctx.act.clearOverlays([4]);
    await ctx.act.nightAct(4, 8, '보호');

    await advanceUntil(ctx, gameId, (g) => g.phase === 'NIGHT' && g.nightTurnRole === 'GUARD', '경비원 차례');
    await ctx.focus(5, '1일차 밤 경비원(5번) 3번 조사');
    await ctx.act.clearOverlays([5]);
    await ctx.act.nightAct(5, 3, '조사');

    // 경비원 차례를 끝내면 마녀사냥꾼(WITCH_HUNTER) 차례 없이 바로 2일차 낮으로 넘어가야 함
    await ctx.focus(6, '첫 밤 마녀사냥꾼 차례 없이 2일차 낮 직행 확인');
    let sawWitchHunterNight1 = false;
    const beforeAdvance = await ctx.e2e.game(gameId);
    if (beforeAdvance?.phase === 'NIGHT' && beforeAdvance?.nightTurnRole === 'WITCH_HUNTER') sawWitchHunterNight1 = true;
    if (beforeAdvance?.phase === 'NIGHT' && beforeAdvance?.nightTurnRole === 'GUARD') await ctx.e2e.advance(gameId);
    const day2Game = await waitGame(
        ctx,
        gameId,
        (g) => {
            if (g.phase === 'NIGHT' && g.nightTurnRole === 'WITCH_HUNTER') sawWitchHunterNight1 = true;
            return g.phase === 'DAY' && g.dayIndex === 2;
        },
        '경비원 뒤 마녀사냥꾼 없이 2일차 낮 직행 대기',
    );
    await ctx.check(!sawWitchHunterNight1, '첫 밤에 서버 nightTurnRole이 WITCH_HUNTER로 열림', { slot: 6 });
    const night1Turns = await frame6.evaluate(() => window.__ep06NightTurns ?? []);
    await ctx.check(!night1Turns.includes('WITCH_HUNTER'), `첫 밤에 마녀사냥꾼 안내가 뜸: ${JSON.stringify(night1Turns)}`, { slot: 6 });

    // 장면 3 · 2일차 7번 암살 확인·3번 처형 뒤 2일차 밤 마녀사냥꾼 시체 확인
    await ctx.scene(3);
    ctx.syncPlayersFromGame(day2Game);
    await ctx.check(
        day2Game.players.find((p) => p.uuid === ctx.slot(7).account.uuid)?.alive === false,
        '1일차 밤 7번 암살 미반영',
        { slot: 7 },
    );

    const nick7 = ctx.slot(7).account.nickname;
    await ctx.focus(1, `2일차 아침 ${nick7}(7번) 살해 연출 확인`);
    await ctx.check(async () => {
        const msg = await frame1.locator('[data-ingame-dawn-report-message]').innerText().catch(() => '');
        return msg.includes(nick7) && msg.includes('살해당했습니다');
    }, '7번 살해 아침 연출 문구 미표시', { slot: 1 });

    await passDawnAndOverlays(ctx, allSlots);

    // 2일차 낮 투표·재판에서 3번(광대) 처형
    const aliveDay2 = [1, 2, 3, 4, 5, 6, 8, 9, 10];
    await executeCandidate(ctx, gameId, aliveDay2, 3, '경비원 조사 결과 3번이 광대입니다!', 5);
    await passExpulsionAndOverlays(ctx, allSlots);

    // 2일차 밤 앞선 생존자 차례를 넘겨 마녀사냥꾼 차례로 이동
    await advanceUntil(ctx, gameId, (g) => g.phase === 'NIGHT' && g.dayIndex === 2 && g.nightTurnRole === 'WITCH_HUNTER', '2일차 밤 마녀사냥꾼 차례 대기');
    await ctx.focus(6, '2일차 밤 마녀사냥꾼(6번) 차례 열림 — 죽은 3번(광대) 시체 확인');
    await ctx.act.clearOverlays([6]);
    await ctx.act.nightAct(6, 3, '확인');

    await advanceUntil(ctx, gameId, (g) => g.phase === 'DAY' && g.dayIndex === 3, '3일차 낮 진입');

    // 조용한 밤 창(QUIET)을 먼저 닫아야 6번 화면에만 3번 확인 결과("광대")가 열림
    const nick3 = ctx.slot(3).account.nickname;
    await ctx.check(async () => {
        const quietBtn = frame6.locator('[data-ingame-dawn-report="QUIET"]').getByRole('button', { name: '확인', exact: true });
        if (await quietBtn.isVisible().catch(() => false)) await quietBtn.evaluate((el) => el.click()).catch(() => {});
        const priv = frame6.locator('[data-ingame-night-private-result="CONFIRM"]');
        if (!(await priv.getByRole('dialog').isVisible().catch(() => false))) return false;
        const text = await priv.innerText().catch(() => '');
        return text.includes(nick3) && text.includes('광대');
    }, '마녀사냥꾼(6번) 시체 확인 결과("광대") 미표시', { slot: 6 });
    await ctx.beat(1200);

    // 다른 참가자(1번)와 확인 대상(3번) 화면에는 확인 결과 창이 안 뜨는지 검증
    await ctx.act.clearOverlays([1, 3], { keepWatching: true, quietDawn: true });
    for (const checkSlot of [1, 3]) {
        await ctx.check(async () => {
            const f = ctx.slot(checkSlot).frame;
            return (await f.locator('[data-ingame-night-private-result]').count()) === 0
                && !(await f.locator('body').innerText().catch(() => '')).includes('확인 결과');
        }, `${checkSlot}번 화면에 마녀사냥꾼 확인 결과가 노출됨`, { slot: checkSlot });
    }
    await ctx.act.clearOverlays(allSlots, { keepWatching: true, quietDawn: true });

    // 장면 4 · 마지막 광대(2번) 처형과 결과 화면 전 직업 표기 확인
    await ctx.scene(4);
    const aliveDay3 = [1, 2, 4, 5, 6, 8, 9, 10];
    const endGame = await executeCandidate(ctx, gameId, aliveDay3, 2, '마지막 광대 2번을 처형합시다!');
    await ctx.check(endGame.phase === 'ENDED' && endGame.winResult?.winner === 'CITIZEN', '시민 진영 승리로 종료되지 않음');

    await waitResultBoard(ctx, allSlots);
    await ctx.focus(1, '결과 화면 "시민 진영 승리" 및 5가지 직업 표기 확인');
    const nick6 = ctx.slot(6).account.nickname;
    await ctx.check(async () => {
        const region = frame1.locator('[aria-label="가면무도회 참가자 정체"]');
        const text = await region.innerText().catch(() => '');
        if (!text.includes('시민 진영 승리')) return false;
        for (const job of ['마녀사냥꾼', '경비원', '의사', '귀족', '광대']) {
            if (!text.includes(job)) return false;
        }
        const row6 = region.locator('li').filter({ hasText: nick6 }).first();
        return (await row6.innerText().catch(() => '')).includes('마녀사냥꾼');
    }, '결과 화면 전 직업(마녀사냥꾼 등) 또는 시민 진영 승리 표기 누락', { slot: 1 });

    // 장면 5 · 결과 화면 끊김 후 '대기방으로' 거절 안내와 '로비로' 확인 창 확인
    // 참고: 결과 화면 DOM과 스토어를 유지한 채 프록시 소켓만 순단→재연결해야 '연결이 끊겨 이 판에서 빠졌습니다' 거절 확인 가능
    await ctx.scene(5);
    await ctx.focus(8, '8번 결과 화면에서 연결 끊김→재연결 후 "대기방으로" 클릭 시 거절 안내 확인');
    await ctx.act.dropAndRestoreSocketOnPage(8, {
        waitDroppedFn: async () => (await ctx.e2e.gameOf(ctx.slot(8).account.uuid)) === null,
    });
    await ctx.act.returnToRoom(8, {
        expectErrorText: "연결이 끊겨 이 판에서 빠졌습니다. '로비로'를 눌러 주세요.",
    });
    await ctx.check(
        async () => (await ctx.slot(8).frame.getByTestId('result-leave-notice').innerText().catch(() => ''))
            .includes("연결이 끊겨 이 판에서 빠졌습니다. '로비로'를 눌러 주세요."),
        '8번 결과 화면 거절 안내 문구 미표시',
        { slot: 8 },
    );

    await ctx.focus(9, '9번 "로비로" 클릭 — 확인 창 "로비로 나가시겠습니까?" 및 로비 이동 확인');
    await ctx.act.exitResultToLobby(9, { expectConfirmText: '로비로 나가시겠습니까?' });
    await ctx.check(
        async () => /\/lobby/.test(ctx.slot(9).frame.url())
            && (await ctx.e2e.gameOf(ctx.slot(9).account.uuid)) === null,
        '9번 로비 이동 또는 판 묶임 해제 실패',
        { slot: 9 },
    );
};
