'use strict';

// 5편(9인 추방 차단·끊김 복귀·피고 이탈·탈주 5분 제한) 관람 실행 파일
// director.js가 스토리 05 실행 때 부름 — 10번 예비 계정으로 교체 입장 뒤 판 끝까지 진행

// 역할 배정 일치 여부 확인 — 재입장·계정 교체 뒤 역할이 어긋나는 사고 막기
function checkRolesMatch(ctx, game, expectedRoles) {
    const byUuid = new Map(game.players.map((p) => [p.uuid, p.role]));
    for (const [slotKey, wantRole] of Object.entries(expectedRoles)) {
        const slotNo = Number(slotKey);
        const got = byUuid.get(ctx.slot(slotNo).account.uuid);
        if (got !== wantRole) return `${slotNo}번 역할 불일치 (기대 ${wantRole}, 실제 ${got})`;
    }
    return null;
}

// 9인 판 카드 이름판이 가운데 채팅 창과 겹치지 않는지 좌표·겹침 순서 확인
async function expectNoOverlapWithChat(frame) {
    return frame.evaluate(() => {
        const chat = document.querySelector('aside[aria-label="채팅"]');
        const plates = [...document.querySelectorAll('[data-ingame-nameplate-plain]')];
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

// 서버 판 요약이 원하는 상태가 될 때까지 짧은 간격으로 폴링
async function waitGame(ctx, gameId, predicate, errorMsg, timeoutMs = 20_000) {
    let latest = null;
    await ctx.check(async () => {
        latest = await ctx.e2e.game(gameId);
        return Boolean(latest && predicate(latest));
    }, errorMsg, { timeoutMs });
    return latest;
}

// 목표 상태 전이면 단계만 한 번 넘겨 자동 5초 마감과 겹쳐 두 칸 넘김 막기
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

// 처형 추방 영상·문구 연출을 끝까지 넘기고 남아 있는 덮개 정리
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

// 결과 화면 인트로 영상을 지나 참가자 정체 결과판이 뜰 때까지 대기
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

// 방 만들기 시도 시 탈주 차단 알림 문구를 받아 검증 (성공 이동이 아니라 차단 확인)
async function assertCreateRoomDesertionBlocked(ctx, slotNo) {
    const frame = ctx.slot(slotNo).frame;
    await ctx.act.goto(slotNo, '/game-setup');
    const createBtn = frame.getByRole('button', { name: '게임 만들기' });
    await ctx.check(async () => await createBtn.isEnabled().catch(() => false), '방 만들기 버튼 활성화 대기', { slot: slotNo });

    const sinceAt = Date.now();
    const waitAlert = typeof ctx.waitNextDialog === 'function'
        ? ctx.waitNextDialog({ accept: true, timeoutMs: 12_000 }).catch((err) => ({ err }))
        : null;
    await ctx.act.click(slotNo, createBtn, '탈주 상태에서 게임 만들기 시도');

    let alertText = '';
    if (waitAlert) {
        const dialogRes = await waitAlert;
        const recent = dialogRes?.err ? ctx.consumeRecentAlert?.(sinceAt) : dialogRes;
        alertText = recent?.message ?? '';
    }

    await ctx.check(
        /^탈주로 [1-5]분 \d{1,2}초 뒤에 참여할 수 있습니다\.$/.test(alertText),
        `방 만들기 탈주 안내 문구 불일치: ${alertText || '알림 없음'}`,
        { slot: slotNo },
    );
    await ctx.check(/\/game-setup/.test(frame.url()), '탈주 차단 후 /game-setup 유지 실패', { slot: slotNo });
}

// 낮 투표로 대상 1명을 재판에 올려 유죄 처형까지 진행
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

    if (reasonText) await ctx.act.tribunalSay(1, reasonText);
    for (const v of aliveSlots) {
        if (v !== targetSlot) await ctx.act.tribunalVote(v, 'GUILTY');
    }

    const after = await advanceUntil(ctx, gameId, (g) => g.phase !== 'TRIBUNAL', `${targetSlot}번 재판 판정`);
    ctx.syncPlayersFromGame(after);
    return after;
}

module.exports = async function runEpisode(ctx) {
    const playSlots = ctx.slots(1, 9);
    await ctx.act.loginAll(playSlots);

    // 장면 1 · 대기방 추방(확인 창 확인)·3회 차단·방장 "뒤로"는 삭제 확인 창(취소)·방장 끊김 15초 뒤 승계·9인 시작
    await ctx.scene(1);
    const room = await ctx.act.createRoom(1, ctx.story.roomSettings);
    for (const s of ctx.slots(2, 9)) await ctx.act.joinByCode(s, room.roomCode);

    // 9번 칸의 초기 계정(차단 확인용)을 3번 추방하고 4번째 입장 차단 확인
    for (let kickNo = 1; kickNo <= 3; kickNo += 1) {
        await ctx.focus(1, `대기방에서 차단 확인 계정 추방 — 확인 창 확인 (${kickNo}/3회)`);
        await ctx.act.kickFromRoom(1, 9);
        await ctx.check(
            async () => (await ctx.e2e.roomOf(ctx.slot(9).account.uuid)) === null
                && /\/multiplay/.test(ctx.slot(9).frame.url()),
            `${kickNo}번째 추방 뒤 9번 방 자리 미해제`,
            { slot: 9 },
        );
        if (kickNo < 3) await ctx.act.joinByCode(9, room.roomCode);
    }

    await ctx.focus(9, '3번 추방된 계정 4번째 코드 입장 시도 — 차단 문구 확인');
    await ctx.act.joinByCode(9, room.roomCode, {
        expectBlocked: /이 방에서 3번 추방되어 더 이상 들어갈 수 없습니다\./,
    });
    await ctx.check(async () => (await ctx.e2e.roomOf(ctx.slot(9).account.uuid)) === null, '3회 추방 차단 계정이 방에 들어감', { slot: 9 });

    // 방장 "뒤로"는 방 삭제(확인 창, 2026-12 사용자 결정) → 취소하면 방·방장 그대로
    await ctx.focus(1, '1번 방장 "뒤로" — 방 삭제 확인 창이 뜸, 취소하면 대기방 그대로');
    await ctx.act.hostBackAsksDelete(1, { accept: false });
    await ctx.check(
        async () => (await ctx.e2e.roomOf(ctx.slot(2).account.uuid))?.hostUuid === ctx.slot(1).account.uuid,
        '취소했는데 방장이 1번이 아님',
        { slot: 1 },
    );

    // 방장 승계는 방장 연결이 끊겨 15초(대기방 자리 남김) 지나 빠질 때 일어남 → 먼저 들어온 손님 2번이 방장 (e2e A01-H-507과 같은 길)
    await ctx.focus(1, '1번 방장 연결 끊김(창 닫음과 같음) — 15초 뒤 방에서 빠짐');
    await ctx.act.disconnectSlot(1);

    await ctx.focus(2, '15초 뒤 먼저 들어온 2번이 새 방장으로 승계됨 확인');
    const frame2 = ctx.slot(2).frame;
    await ctx.check(
        async () => (await ctx.e2e.roomOf(ctx.slot(2).account.uuid))?.hostUuid === ctx.slot(2).account.uuid
            && await frame2.getByRole('button', { name: '게임시작' }).isVisible().catch(() => false)
            && await frame2.getByRole('button', { name: '참가자 추방' }).isVisible().catch(() => false),
        '2번에게 방장이 승계되지 않음 (방장 끊김 15초 뒤)',
        { slot: 2, timeoutMs: 35_000 },
    );
    await ctx.check(async () => (await ctx.e2e.roomOf(ctx.slot(1).account.uuid)) === null, '끊긴 1번이 방에서 안 빠짐', { slot: 1 });

    await ctx.act.joinByCode(1, room.roomCode);
    await ctx.act.reloginSlot(9, ctx.slot(10).account);
    await ctx.act.joinByCode(9, room.roomCode);

    for (const s of playSlots) await ctx.act.ready(s);
    const gameId = await ctx.act.startGame(2, ctx.story.roles);
    const initGame = await waitGame(ctx, gameId, (g) => g.players.length === 9, '9인 게임 시작');
    ctx.syncPlayersFromGame(initGame);

    const roleErr = checkRolesMatch(ctx, initGame, ctx.story.roles);
    await ctx.check(!roleErr, roleErr || '9인 역할 배정 확인');

    await advanceUntil(ctx, gameId, (g) => g.phase === 'DAY' && g.dayIndex === 1, '1일차 낮 진입');
    await ctx.act.clearOverlays(playSlots);

    const frame1 = ctx.slot(1).frame;
    await ctx.check(async () => (await frame1.locator('[data-ingame-player-nickname]').count()) === 9, '9인 카드 수 불일치', { slot: 1 });
    const layoutErr = await expectNoOverlapWithChat(frame1);
    await ctx.check(!layoutErr, layoutErr || '9인 보드 이름표 배치 확인', { slot: 1 });

    // 장면 2 · 판 중 60초 내 끊김 복귀
    await ctx.scene(2);
    const nick6 = ctx.slot(6).account.nickname;
    await ctx.focus(6, '1일차 낮 6번 연결 끊김');
    await ctx.act.disconnectSlot(6);

    await ctx.focus(1, '다른 참가자 화면에 6번 "연결 끊김" 배지 표시 확인');
    const card6On1 = frame1.locator(`[data-ingame-player-nickname="${nick6}"]`);
    await ctx.check(
        async () => (await card6On1.getAttribute('data-ingame-player-status').catch(() => null)) === 'disconnected',
        '6번 카드가 연결 끊김 상태로 바뀌지 않음',
        { slot: 1 },
    );

    await ctx.focus(6, '60초 지나기 전 6번 재접속 — 정상 복귀 및 채팅 확인');
    await ctx.act.reconnectSlot(6);
    await ctx.check(
        async () => /\/ingame/.test(ctx.slot(6).frame.url())
            && (await card6On1.getAttribute('data-ingame-player-status').catch(() => null)) === 'alive',
        '6번이 60초 내 정상 복귀하지 못함',
        { slot: 6 },
    );
    await ctx.act.say(6, '잠깐 끊겼다가 바로 돌아왔습니다');
    await ctx.check(
        async () => (await frame1.locator('[aria-label="채팅 내역"]').innerText().catch(() => '')).includes('잠깐 끊겼다가 바로 돌아왔습니다'),
        '복귀한 6번의 채팅이 다른 참가자에게 보이지 않음',
        { slot: 1 },
    );

    // 장면 3 · 1일차 재판 중 피고(7번) 스스로 이탈
    await ctx.scene(3);
    await ctx.act.readyForVote(playSlots);
    await advanceUntil(ctx, gameId, (g) => g.phase === 'DAY' && g.dayPhase === 'DAY_VOTE', '1일차 낮 투표 전환');

    for (const v of [1, 2, 3, 4, 5, 6, 8, 9]) await ctx.act.voteCard(v, 7);
    await ctx.act.abstain(7);

    const tribunal = await advanceUntil(ctx, gameId, (g) => g.phase === 'TRIBUNAL', '7번 재판 진입');
    await ctx.check(tribunal.tribunal?.defendantUuid === ctx.slot(7).account.uuid, '7번이 재판 피고가 아님', { slot: 7 });

    await ctx.focus(7, '재판 중 피고(7번) 스스로 나가기 — 패배·탈주 안내 후 이탈');
    await ctx.check(
        async () => await ctx.slot(7).frame.locator('[data-ingame-tribunal-presentation]').isVisible().catch(() => false),
        '7번 재판 창이 열리지 않음',
        { slot: 7 },
    );
    await ctx.act.leaveGame(7, {
        expectConfirmText: /패배로 기록되고 골드를 못 받습니다/,
    });

    const nick7 = ctx.slot(7).account.nickname;
    const afterLeave = await waitGame(
        ctx,
        gameId,
        (g) => g.phase === 'NIGHT'
            && g.dayIndex === 1
            && g.players.find((p) => p.uuid === ctx.slot(7).account.uuid)?.alive === false,
        '피고 이탈 뒤 밤 진입 및 7번 사망 처리 대기',
    );
    ctx.syncPlayersFromGame(afterLeave);

    await ctx.focus(1, '재판 창 닫힘 및 7번 사망 처리·밤 전환 확인');
    await ctx.check(
        async () => (await frame1.locator('[data-ingame-tribunal-presentation]').count()) === 0
            && (await frame1.locator('[data-ingame-phase-entrance="NIGHT"]').getByRole('dialog').isVisible().catch(() => false))
            && (await frame1.locator(`[data-ingame-player-nickname="${nick7}"]`).getAttribute('data-ingame-player-status').catch(() => null)) === 'dead',
        '피고 이탈 후 재판 닫힘·사망 처리·밤 전환 확인 실패',
        { slot: 1 },
    );

    const activeSlots = [1, 2, 3, 4, 5, 6, 8, 9];
    await ctx.act.clearOverlays(activeSlots);

    // 장면 4 · 탈주한 7번 5분 입장 제한 확인
    await ctx.scene(4);
    await ctx.focus(7, '탈주한 7번 방 만들기·코드 입장 시도 — 5분 제한 차단 확인');
    await assertCreateRoomDesertionBlocked(ctx, 7);
    await ctx.act.joinByCode(7, 'ABCDEF', {
        expectBlocked: /^탈주로 [1-5]분 \d{1,2}초 뒤에 참여할 수 있습니다\.$/,
    });

    // 장면 5 · 남은 8명 인원으로 광대(2·3번) 처형 → 시민 진영 승리
    await ctx.scene(5);
    await advanceUntil(ctx, gameId, (g) => g.phase === 'DAY' && g.dayIndex === 2, '2일차 낮 진입');
    await ctx.act.clearOverlays(activeSlots, { quietDawn: true });

    await ctx.focus(1, '2일차 낮 투표·재판으로 광대 2번 처형');
    await executeCandidate(ctx, gameId, activeSlots, 2, '2번부터 재판에서 처형합시다!');
    await passExpulsionAndOverlays(ctx, activeSlots);

    await advanceUntil(ctx, gameId, (g) => g.phase === 'DAY' && g.dayIndex === 3, '3일차 낮 진입');
    await ctx.act.clearOverlays(activeSlots, { quietDawn: true });

    await ctx.focus(1, '3일차 남은 광대 3번 처형으로 시민 진영 승리');
    const aliveDay3 = [1, 3, 4, 5, 6, 8, 9];
    const endGame = await executeCandidate(ctx, gameId, aliveDay3, 3, '남은 광대 3번까지 처형합시다!');
    await ctx.check(endGame.phase === 'ENDED' && endGame.winResult?.winner === 'CITIZEN', '시민 진영 승리로 종료되지 않음');

    await waitResultBoard(ctx, activeSlots);
    await ctx.focus(1, '결과 화면 "시민 진영 승리" 확인');
    await ctx.check(
        async () => (await frame1.locator('[aria-label="가면무도회 참가자 정체"]').innerText().catch(() => '')).includes('시민 진영 승리'),
        '결과 화면에 시민 진영 승리 미표시',
        { slot: 1 },
    );
};
