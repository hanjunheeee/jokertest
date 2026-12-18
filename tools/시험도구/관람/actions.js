'use strict';

// 순수 PC 화면 조작 모음 파일 — 모든 클릭·입력·판 진행·초대·나가기 동작을 실제 브라우저 DOM으로 수행함
// director.js가 ctx.act로 묶어 episodes/ep01~06.js에 넘김
const escapeRe = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const firstLine = (err) => String(err?.message ?? err ?? '알 수 없는 오류').split('\n')[0].slice(0, 260);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const ROLE_LABELS = Object.freeze({
    JOKER: '광대',
    CITIZEN: '귀족',
    DOCTOR: '의사',
    GUARD: '경비원',
    WITCH_HUNTER: '마녀사냥꾼',
});

const OVERLAY_DIALOGS = Object.freeze(['단계 전환 안내', '밤 역할 안내', '알림', '밤 조사 결과', '내 역할 보기']);

// 기대 글자(문자열 부분 포함 또는 정규식) 일치 여부 판단
function textMatches(actual, expected) {
    const str = String(actual ?? '');
    if (expected instanceof RegExp) return expected.test(str);
    return str.includes(String(expected ?? ''));
}

// 참가자 보드 카드 로케이터 (동료 배지·사망·연결 끊김 접두사 포함)
function cardLocator(scope, nickname) {
    const esc = escapeRe(nickname);
    return scope.getByRole('button', {
        name: new RegExp(`^((사망 |연결 끊김 )?${esc}|${esc} · 동료 [^,]+(, (사망|연결 끊김))?)$`),
    });
}

// 본인 카드 로케이터 (의사 자기 보호용)
function selfCardLocator(scope, nickname) {
    const esc = escapeRe(nickname);
    return scope.getByRole('button', {
        name: new RegExp(`^(사망 |연결 끊김 )?본인 ${esc}$`),
    });
}

// 버튼·입력칸이 disabled에서 풀릴 때까지 기다림
async function waitEnabled(locator, timeoutMs = 10_000) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
        const disabled = await locator.evaluate((el) => Boolean(el.disabled) || el.getAttribute('aria-disabled') === 'true').catch(() => true);
        if (!disabled) return;
        await sleep(100);
    }
    throw new Error(`요소가 ${timeoutMs}ms 안에 활성화되지 않음`);
}

// 액션 묶음 생성기 — ctx.check·ctx.beat·shellPage를 받아 실제 PC 조작 메서드를 돌려줌
module.exports = function createActions(ctx) {
    // 오류를 ctx.check 실패 처리로 넘김 (스토리 전환·이미 처리된 검증 오류는 그대로 통과)
    async function failAction(slotNo, label, err) {
        if (err?.code === 'STORY_SWITCH' || err?.isCheckError) throw err;
        await ctx.check(false, `${label} 실패 (${slotNo}번): ${firstLine(err)}`, { slot: slotNo });
    }

    // 겉 화면 카메라를 행동 칸으로 옮기고 자동 따라가기 전환 시간을 잠깐 줌
    async function switchFocus(slotNo) {
        ctx.server.patchDirectorState({ actingSlot: slotNo });
        const st = ctx.server.getDirectorState();
        if (st.autoFollow) {
            const deadline = Date.now() + (ctx.selfcheck ? 80 : 250);
            while (Date.now() < deadline) {
                const t = await ctx.shellPage.evaluate(() => window.__THEATER || null).catch(() => null);
                if (t && (t.gridMode || t.shownSlot === slotNo)) break;
                await sleep(25);
            }
        }
        await sleep(ctx.selfcheck ? 30 : 120);
    }

    // 겉 화면 현재 보기 상태 읽기 (보는 칸·격자 여부)
    async function readTheater() {
        return ctx.shellPage.evaluate(() => window.__THEATER || { shownSlot: 1, gridMode: false }).catch(() => ({ shownSlot: 1, gridMode: false }));
    }

    // 내부 공용 클릭 — 보는 칸이면 금색 파동 + 진짜 클릭, 안 보는 칸·격자·domClick이면 DOM click
    async function performClick(slotNo, locator, label = '', { rippleMs = 550, postBeatMs = 450, showRipple = true, beforeClick = null, domClick = false } = {}) {
        await ctx.beat(0);
        const frame = await ctx.ensureFrame(slotNo);
        await switchFocus(slotNo);

        const target = locator.first();
        await target.waitFor({ state: 'visible', timeout: 15_000 });
        await waitEnabled(target, 10_000);

        const theater = await readTheater();
        if (theater.shownSlot === slotNo && !theater.gridMode) {
            await target.scrollIntoViewIfNeeded().catch(() => {});
            if (showRipple && rippleMs > 0) {
                const pos = await target.evaluate((el) => {
                    const r = el.getBoundingClientRect();
                    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
                });
                const speed = ctx.server.getDirectorState().speed || 1;
                const dur = ctx.selfcheck ? Math.min(rippleMs, 60) : Math.round(rippleMs / speed);
                await frame.evaluate(({ x, y, text, ms }) => {
                    window.__theaterShowClick?.(x, y, text, ms);
                }, { x: pos.x, y: pos.y, text: String(label || ''), ms: dur }).catch(() => {});
                await ctx.beat(ctx.selfcheck ? Math.min(rippleMs, 60) : rippleMs);
            }
            if (typeof beforeClick === 'function') await beforeClick();
            if (domClick) await target.evaluate((el) => el.click());
            else await target.click({ timeout: 10_000 });
        } else {
            if (typeof beforeClick === 'function') await beforeClick();
            await target.evaluate((el) => el.click());
        }

        if (postBeatMs > 0) await ctx.beat(ctx.selfcheck ? Math.min(postBeatMs, 40) : postBeatMs);
    }

    // 보는 칸 여부·파동 규칙을 지켜 버튼 클릭
    async function click(slotNo, locator, label = '', opts = {}) {
        try {
            await performClick(slotNo, locator, label, { rippleMs: 550, postBeatMs: 450, showRipple: true, ...opts });
        } catch (err) {
            await failAction(slotNo, label ? `'${label}' 클릭` : '클릭', err);
        }
    }

    // 화살표 연타·확인 창 닫기용 짧은 클릭 (파동은 줄이고 백그라운드 규칙은 똑같이 적용)
    async function clickFast(slotNo, locator, label = '') {
        try {
            await performClick(slotNo, locator, label, { rippleMs: 140, postBeatMs: 90, showRipple: !ctx.selfcheck });
        } catch (err) {
            await failAction(slotNo, label ? `'${label}' 클릭` : '빠른 클릭', err);
        }
    }

    // 입력칸 채우기 (보는 칸이면 금색 표시 뒤 입력)
    async function fill(slotNo, locator, value, label = '') {
        try {
            await ctx.beat(0);
            const frame = await ctx.ensureFrame(slotNo);
            await switchFocus(slotNo);

            const target = locator.first();
            await target.waitFor({ state: 'visible', timeout: 15_000 });
            const theater = await readTheater();
            if (theater.shownSlot === slotNo && !theater.gridMode) {
                const pos = await target.evaluate((el) => {
                    const r = el.getBoundingClientRect();
                    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
                });
                const speed = ctx.server.getDirectorState().speed || 1;
                const dur = ctx.selfcheck ? 40 : Math.round(280 / speed);
                await frame.evaluate(({ x, y, text, ms }) => {
                    window.__theaterShowClick?.(x, y, text, ms);
                }, { x: pos.x, y: pos.y, text: String(label || '입력'), ms: dur }).catch(() => {});
                await ctx.beat(ctx.selfcheck ? 40 : 280);
            }
            await target.fill(String(value), { timeout: 10_000 });
            await ctx.beat(ctx.selfcheck ? 40 : 300);
        } catch (err) {
            await failAction(slotNo, label ? `'${label}' 입력` : '입력', err);
        }
    }

    // 특정 주소 경로로 이동
    async function goto(slotNo, pathname) {
        try {
            await ctx.beat(0);
            const s = ctx.slot(slotNo);
            const frame = await ctx.ensureFrame(slotNo);
            const url = pathname.startsWith('http')
                ? pathname
                : `${s.url}${pathname.startsWith('/') ? '' : '/'}${pathname}`;
            await frame.goto(url, { waitUntil: 'domcontentloaded', timeout: 25_000 });
            await ctx.beat(ctx.selfcheck ? 40 : 300);
        } catch (err) {
            await failAction(slotNo, `${pathname} 이동`, err);
        }
    }

    // 현재 칸 새로고침 — 옛 문서에 걸리지 않게 표식 뒤 리액트 루트 마운트까지 대기
    async function reload(slotNo) {
        try {
            await ctx.beat(0);
            const frame = await ctx.ensureFrame(slotNo);
            await frame.evaluate(() => {
                window.__theaterReloadMark = true;
                location.reload();
            });
            await frame.waitForFunction(
                () => !window.__theaterReloadMark && document.readyState !== 'loading' && Boolean(document.querySelector('#root > *')),
                null,
                { timeout: 20_000 },
            );
            await ctx.beat(ctx.selfcheck ? 40 : 400);
        } catch (err) {
            await failAction(slotNo, '새로고침', err);
        }
    }

    // 로비 인트로 영상 건너뛰기 (안 뜨면 그냥 지나감)
    async function skipIntroIfShown(frame, timeoutMs = 2500) {
        const skip = frame.getByRole('button', { name: '인트로 건너뛰기' });
        const shown = await skip.waitFor({ state: 'visible', timeout: timeoutMs }).then(() => true, () => false);
        if (!shown) return;
        await skip.evaluate((el) => el.click()).catch(() => {});
        await skip.waitFor({ state: 'hidden', timeout: 5000 }).catch(() => {});
    }

    // 칸 하나를 자기 서브도메인 origin 안에서 API 로그인 뒤 로비로 보냄
    async function loginOneSlot(slotNo, account) {
        const s = ctx.slot(slotNo);
        const frame = await ctx.ensureFrame(slotNo);
        if (!frame.url().startsWith(s.url)) {
            await frame.goto(`${s.url}/`, { waitUntil: 'domcontentloaded', timeout: 20_000 });
        }

        let lastErr = null;
        for (let attempt = 1; attempt <= 4; attempt += 1) {
            const res = await frame.evaluate(async ({ email, password }) => {
                try {
                    localStorage.setItem('joker.ingame.timerPlacement', 'timebar');
                } catch { /* 저장 막힘 무시 */ }
                const r = await fetch('/auth/login', {
                    method: 'POST',
                    credentials: 'include',
                    headers: { 'content-type': 'application/json' },
                    body: JSON.stringify({ email, password, rememberMe: false }),
                });
                return { ok: r.ok, status: r.status, text: await r.text().catch(() => '') };
            }, { email: account.email, password: account.password });
            if (res.ok) { lastErr = null; break; }
            lastErr = new Error(`로그인 ${res.status} ${res.text.slice(0, 120)}`);
            if (res.status < 500 || attempt >= 4) break;
            await sleep(150 * attempt);
        }
        if (lastErr) throw lastErr;

        await goto(slotNo, '/lobby');
        await skipIntroIfShown(frame, 2500);
        await frame.getByRole('navigation', { name: '로비 메뉴' }).waitFor({ state: 'visible', timeout: 15_000 });
        ctx.setPlayerStatus(slotNo, { nickname: account.nickname, status: 'lobby' });
    }

    // 여러 칸 일괄 로그인 + 로비 진입 + 하단 바 닉네임 갱신
    async function loginAll(slotNumbers) {
        const list = Array.isArray(slotNumbers)
            ? slotNumbers
            : ctx.slots(1, ctx.story.playerCount + (Number(ctx.story.extraPlayers) || 0));
        for (const n of list) {
            try {
                await ctx.beat(0);
                await loginOneSlot(n, ctx.slot(n).account);
            } catch (err) {
                await failAction(n, '로그인', err);
            }
        }
    }

    // 특정 칸 계정 로그아웃 뒤 새 계정으로 갈아타기
    async function reloginSlot(slotNo, newAccount) {
        try {
            await ctx.beat(0);
            const s = ctx.slot(slotNo);
            const frame = await ctx.ensureFrame(slotNo);
            if (!frame.url().startsWith(s.url)) {
                await frame.goto(`${s.url}/`, { waitUntil: 'domcontentloaded', timeout: 20_000 });
            }
            await frame.evaluate(async () => {
                await fetch('/auth/logout', { method: 'POST', credentials: 'include' }).catch(() => {});
                try { localStorage.clear(); sessionStorage.clear(); } catch { /* 무시 */ }
            });
            const entry = ctx.slotEntries.get(slotNo);
            if (entry) {
                // 다른 예비 칸 계정을 끌어왔으면 그 예비 칸은 중복 판정에서 제외함
                for (const [otherNo, otherEntry] of ctx.slotEntries.entries()) {
                    if (otherNo !== slotNo && otherEntry.account?.uuid === newAccount?.uuid) {
                        otherEntry.reassigned = true;
                        ctx.setPlayerStatus(otherNo, { status: 'out', role: '교체됨' });
                    }
                }
                entry.account = { ...newAccount };
                entry.reassigned = false;
            }
            await loginOneSlot(slotNo, newAccount);
        } catch (err) {
            await failAction(slotNo, '계정 교체 로그인', err);
        }
    }

    // 설정 칸 화살표 옆 현재 값 읽기
    async function setupStepperText(frame, label) {
        const dec = frame.getByRole('button', { name: `${label} 감소`, exact: true });
        return (await dec.locator('..').innerText()).trim();
    }

    // 설정 숫자 칸을 목표 값까지 화살표로 맞춤
    async function setSetupNumber(slotNo, frame, label, target) {
        for (let i = 0; i < 16; i += 1) {
            const now = parseInt(await setupStepperText(frame, label), 10);
            if (now === target) return;
            const side = now < target ? '증가' : '감소';
            await clickFast(slotNo, frame.getByRole('button', { name: `${label} ${side}`, exact: true }), `${label} ${side}`);
        }
        throw new Error(`설정 '${label}'을 ${target}로 못 맞춤`);
    }

    // 확인 창 기다렸다 수락하기(accept=false면 취소) → { type, message } (누르기 전에 불러 둠)
    // PC 확인 창은 2026-12-03부터 양피지 확인 창(data-testid=parchment-confirm)으로 뜸, 옛 브라우저 확인 창도 받음 → 먼저 뜬 쪽을 받음
    function armConfirm(frame, { timeoutMs = 15_000, accept = true } = {}) {
        const native = ctx.waitNextDialog({ accept, timeoutMs });
        const box = frame.locator('[data-testid="parchment-confirm"]');
        const parchment = (async () => {
            await box.waitFor({ state: 'visible', timeout: timeoutMs });
            native.cancel?.();
            const message = (await box.locator('p').allInnerTexts()).map((t) => t.trim()).filter(Boolean).join('\n');
            await box.getByRole('button', { name: accept ? '확인' : '취소', exact: true }).click({ timeout: 5000 });
            return { type: 'confirm', message, at: Date.now() };
        })();
        native.then(() => {}, () => {});
        parchment.then(() => {}, () => {});
        return Promise.any([native, parchment]).catch(() => {
            throw new Error(`확인 창이 안 뜸 (${timeoutMs}ms)`);
        });
    }

    // 방 설정 값에서 역할별 인원 목표 뽑기 → 예: { jokers: 2, doctors: 1 } → { JOKER: 2, DOCTOR: 1 }
    // custom({JOKER..})이 먼저, 없는 역할만 jokers·doctors·guards·witchHunters로 채움 (안 준 역할은 화면의 추천 값 그대로 둠)
    function roleTargetsOf(settings) {
        const targets = { ...(settings.custom ?? {}) };
        const aliases = { jokers: 'JOKER', doctors: 'DOCTOR', guards: 'GUARD', witchHunters: 'WITCH_HUNTER' };
        for (const [key, role] of Object.entries(aliases)) {
            if (settings[key] !== undefined && targets[role] === undefined) targets[role] = settings[key];
        }
        return Object.entries(targets).filter(([, count]) => count !== undefined);
    }

    // 방 만들기/방 설정 변경 패널 채우기 (createRoom·updateRoomSettings 공용)
    // 2026-12-05 규칙: 자동/직접 지정 고르기 칸과 "광대(마피아) 플레이어 수" 칸은 없어지고 역할별 줄("광대 인원" 등)만 남음
    // 정원을 바꾸면 화면이 그 정원 추천 구성으로 역할 줄을 다시 채움 → 정원 먼저, 역할 줄은 그 뒤 (옛 값 auto는 할 것 없어 안 봄)
    async function fillRoomSettings(hostSlot, settings = {}) {
        const frame = await ctx.ensureFrame(hostSlot);
        const tabBtn = (name) => frame.getByRole('navigation', { name: '인게임 설정 탭' }).getByRole('button', { name, exact: true });

        await clickFast(hostSlot, tabBtn('일반'), '일반 탭');

        const codeOnly = settings.code !== undefined
            ? Boolean(settings.code)
            : (settings.accessType !== undefined ? settings.accessType === 'code' : undefined);
        if (codeOnly !== undefined) {
            const box = frame.getByRole('checkbox', { name: '코드로만 참가', exact: true });
            const cur = (await box.getAttribute('aria-checked')) === 'true';
            if (cur !== codeOnly) await clickFast(hostSlot, box, '코드로만 참가');
        }

        if (settings.maxPlayers !== undefined) {
            await setSetupNumber(hostSlot, frame, '최대 플레이어 수', settings.maxPlayers);
        }

        // 줄이는 역할 먼저 (합이 정원을 넘는 중간 상태를 피함)
        const roleLabel = (role) => `${ROLE_LABELS[role] || role} 인원`;
        const roleTargets = roleTargetsOf(settings);
        const nowCounts = {};
        for (const [role] of roleTargets) nowCounts[role] = parseInt(await setupStepperText(frame, roleLabel(role)), 10);
        roleTargets.sort(([a, x], [b, y]) => (x - nowCounts[a]) - (y - nowCounts[b]));
        for (const [role, count] of roleTargets) {
            await setSetupNumber(hostSlot, frame, roleLabel(role), count);
        }

        const hasMeeting = ['discussion', 'vote', 'tribunal', 'night', 'roleNights'].some((k) => settings[k] !== undefined);
        if (!hasMeeting) return;

        await clickFast(hostSlot, tabBtn('회의&투표'), '회의&투표 탭');
        if (settings.discussion !== undefined) await setSetupNumber(hostSlot, frame, '낮 토론 시간 조절', settings.discussion);
        if (settings.vote !== undefined) await setSetupNumber(hostSlot, frame, '낮 투표 시간 조절', settings.vote);
        if (settings.tribunal !== undefined) await setSetupNumber(hostSlot, frame, '재판 시간 조절', settings.tribunal);
        if (settings.night !== undefined) await setSetupNumber(hostSlot, frame, '밤 행동 시간 조절', settings.night);
        for (const [role, sec] of Object.entries(settings.roleNights ?? {})) {
            await setSetupNumber(hostSlot, frame, `${ROLE_LABELS[role] || role} 밤 시간 조절`, sec);
        }
    }

    // 로비 → 게임플레이 → 방 찾기 → 방 만들기 순서로 방 생성
    async function createRoom(hostSlot, settings = {}, opts = {}) {
        const expectBlocked = opts.expectBlocked ?? settings.expectBlocked ?? null;
        try {
            await ctx.beat(0);
            const s = ctx.slot(hostSlot);
            const frame = await ctx.ensureFrame(hostSlot);
            const curPath = new URL(frame.url()).pathname;

            if (curPath !== '/game-setup') {
                if (curPath !== '/multiplay') {
                    if (curPath !== '/lobby') await goto(hostSlot, '/lobby');
                    await click(hostSlot, frame.getByRole('navigation', { name: '로비 메뉴' }).getByRole('button', { name: '게임플레이' }), '게임플레이');
                    await frame.waitForURL(/\/gameMode/, { timeout: 15_000 });
                    await click(hostSlot, frame.getByRole('button', { name: '방 찾기', exact: true }), '방 찾기');
                    await frame.waitForURL(/\/multiplay/, { timeout: 15_000 });
                }
                await click(hostSlot, frame.getByRole('button', { name: '방 만들기' }), '방 만들기');
                await frame.waitForURL(/\/game-setup/, { timeout: 15_000 });
            }

            await frame.getByRole('button', { name: '게임 만들기' }).waitFor({ state: 'visible', timeout: 15_000 });
            await fillRoomSettings(hostSlot, settings);

            const sinceAt = Date.now();
            await click(hostSlot, frame.getByRole('button', { name: '게임 만들기' }), '게임 만들기');

            if (expectBlocked) {
                await ctx.check(async () => {
                    const notice = await frame.getByTestId('entry-failure-notice').innerText().catch(() => '');
                    const alertMsg = ctx.consumeRecentAlert(sinceAt)?.message ?? '';
                    return textMatches(notice, expectBlocked) || textMatches(alertMsg, expectBlocked);
                }, `방 만들기 차단 문구 확인 실패 (기대: ${expectBlocked})`, { slot: hostSlot });
                return { blocked: true };
            }

            await frame.waitForURL(/\/game-matching/, { timeout: 20_000 });
            await frame.getByRole('button', { name: '게임시작' }).waitFor({ state: 'visible', timeout: 15_000 });

            let room = null;
            await ctx.check(async () => {
                room = await ctx.e2e.roomOf(s.account.uuid);
                return Boolean(room?.roomId);
            }, '생성된 방 정보를 서버에서 못 찾음', { slot: hostSlot });

            return {
                roomId: room.roomId,
                roomCode: room.roomCode,
                title: `${s.account.nickname}의 방`,
                room,
            };
        } catch (err) {
            await failAction(hostSlot, '방 만들기', err);
            return null;
        }
    }

    // 6자리 방 코드로 대기방 입장 (차단 기대 시 오류 문구 검증)
    async function joinByCode(slotNo, roomCode, { expectBlocked } = {}) {
        try {
            await ctx.beat(0);
            const frame = await ctx.ensureFrame(slotNo);
            const curPath = new URL(frame.url()).pathname;

            if (curPath === '/lobby') {
                await click(slotNo, frame.getByRole('navigation', { name: '로비 메뉴' }).getByRole('button', { name: '게임플레이' }), '게임플레이');
                await frame.waitForURL(/\/gameMode/, { timeout: 15_000 });
                await click(slotNo, frame.getByRole('button', { name: '비밀연회장', exact: true }), '비밀연회장');
                await frame.waitForURL(/\/roomInvite/, { timeout: 15_000 });
            } else if (curPath === '/multiplay') {
                await click(slotNo, frame.getByRole('button', { name: '코드로 참가' }), '코드로 참가');
                await frame.waitForURL(/\/roomInvite/, { timeout: 15_000 });
            } else if (curPath !== '/roomInvite') {
                await goto(slotNo, '/roomInvite');
            }

            const code = String(roomCode).trim().toUpperCase();
            await frame.getByRole('textbox', { name: '방 코드 1번째 자리' }).waitFor({ state: 'visible', timeout: 15_000 });
            await switchFocus(slotNo);
            for (let i = 0; i < 6; i += 1) {
                const box = frame.getByRole('textbox', { name: `방 코드 ${i + 1}번째 자리` });
                await box.fill(code[i] ?? '', { timeout: 5000 });
            }
            await ctx.beat(ctx.selfcheck ? 40 : 300);

            const sinceAt = Date.now();
            await click(slotNo, frame.getByRole('button', { name: '참여하기' }), '참여하기');

            if (expectBlocked) {
                await ctx.check(async () => {
                    const notice = await frame.getByTestId('entry-failure-notice').innerText().catch(() => '');
                    const alertMsg = ctx.consumeRecentAlert(sinceAt)?.message ?? '';
                    return textMatches(notice, expectBlocked) || textMatches(alertMsg, expectBlocked);
                }, `방 코드 입장 차단 확인 실패 (기대: ${expectBlocked})`, { slot: slotNo });
                return { blocked: true };
            }

            await frame.waitForURL(/\/game-matching/, { timeout: 20_000 });
            return { blocked: false };
        } catch (err) {
            await failAction(slotNo, '방 코드 입장', err);
            return null;
        }
    }

    // 공개 방 목록에서 제목으로 방을 찾아 클릭 후 입장
    async function joinPublicRoom(slotNo, roomTitle) {
        try {
            await ctx.beat(0);
            const frame = await ctx.ensureFrame(slotNo);
            const curPath = new URL(frame.url()).pathname;

            if (curPath === '/lobby') {
                await click(slotNo, frame.getByRole('navigation', { name: '로비 메뉴' }).getByRole('button', { name: '게임플레이' }), '게임플레이');
                await frame.waitForURL(/\/gameMode/, { timeout: 15_000 });
                await click(slotNo, frame.getByRole('button', { name: '방 찾기', exact: true }), '방 찾기');
                await frame.waitForURL(/\/multiplay/, { timeout: 15_000 });
            } else if (curPath !== '/multiplay') {
                await goto(slotNo, '/multiplay');
            }

            const panel = frame.getByRole('region', { name: '공개 방 목록' });
            await panel.waitFor({ state: 'visible', timeout: 15_000 });
            const rowPattern = new RegExp(`^(?:\\d+단계\\s+)?${escapeRe(roomTitle)},`);

            let foundRow = null;
            const deadline = Date.now() + 15_000;
            while (Date.now() < deadline && !foundRow) {
                const prev = panel.getByRole('button', { name: '이전 페이지' });
                while (await prev.isEnabled().catch(() => false)) await clickFast(slotNo, prev, '이전 페이지');
                for (let p = 0; p < 20; p += 1) {
                    const candidate = panel.getByRole('button', { name: rowPattern });
                    if ((await candidate.count()) > 0) {
                        foundRow = candidate.first();
                        break;
                    }
                    const next = panel.getByRole('button', { name: '다음 페이지' });
                    if (!(await next.isEnabled().catch(() => false))) break;
                    await clickFast(slotNo, next, '다음 페이지');
                }
                if (!foundRow) await sleep(400);
            }

            if (!foundRow) throw new Error(`공개 방 목록에서 '${roomTitle}' 못 찾음`);
            await click(slotNo, foundRow, `${roomTitle} 선택`);
            await click(slotNo, frame.getByRole('button', { name: '선택한 방 입장' }), '선택한 방 입장');
            await frame.waitForURL(/\/game-matching/, { timeout: 20_000 });
        } catch (err) {
            await failAction(slotNo, '공개 방 입장', err);
        }
    }

    // 대기방 준비완료
    async function ready(slotNo) {
        try {
            const frame = await ctx.ensureFrame(slotNo);
            const cancel = frame.getByRole('button', { name: '준비취소' });
            if (await cancel.isVisible().catch(() => false)) return;
            await click(slotNo, frame.getByRole('button', { name: '준비완료' }), '준비완료');
            await cancel.waitFor({ state: 'visible', timeout: 15_000 });
        } catch (err) {
            await failAction(slotNo, '준비완료', err);
        }
    }

    // 대기방 준비취소
    async function unready(slotNo) {
        try {
            const frame = await ctx.ensureFrame(slotNo);
            const btn = frame.getByRole('button', { name: '준비완료' });
            if (await btn.isVisible().catch(() => false)) return;
            await click(slotNo, frame.getByRole('button', { name: '준비취소' }), '준비취소');
            await btn.waitFor({ state: 'visible', timeout: 15_000 });
        } catch (err) {
            await failAction(slotNo, '준비취소', err);
        }
    }

    // 대기방 방장 설정 변경 후 저장
    async function updateRoomSettings(hostSlot, changes = {}) {
        try {
            const frame = await ctx.ensureFrame(hostSlot);
            await click(hostSlot, frame.getByRole('button', { name: '방 설정 변경', exact: true }), '방 설정 변경');
            const save = frame.getByRole('button', { name: '설정 저장', exact: true });
            await save.waitFor({ state: 'visible', timeout: 15_000 });
            await fillRoomSettings(hostSlot, changes);
            await click(hostSlot, save, '설정 저장');
            await save.waitFor({ state: 'hidden', timeout: 15_000 });
            await ctx.beat(ctx.selfcheck ? 40 : 400);
        } catch (err) {
            await failAction(hostSlot, '방 설정 변경', err);
        }
    }

    // 대기방에서 참가자 추방 (줄 "추방" → 확인 창 "확인")
    // 2026-12-17부터 줄 "추방"을 누르면 양피지 확인 창이 한 번 더 뜸 → 확인까지 눌러야 나감 (e2e _a01b-kick-kit pressKickRow와 같은 흐름)
    async function kickFromRoom(hostSlot, targetSlot) {
        try {
            const frame = await ctx.ensureFrame(hostSlot);
            const target = ctx.slot(targetSlot);
            await click(hostSlot, frame.getByRole('button', { name: '참가자 추방', exact: true }), '참가자 추방');
            const dialog = frame.getByRole('dialog', { name: '플레이어 추방' });
            await dialog.waitFor({ state: 'visible', timeout: 15_000 });
            const exactRow = dialog.getByRole('listitem').filter({ has: frame.getByText(target.account.nickname, { exact: true }) });
            const row = (await exactRow.count()) > 0
                ? exactRow.first()
                : dialog.getByRole('listitem').filter({ hasText: target.account.nickname }).first();
            let dlgPromise = null;
            await click(hostSlot, row.getByRole('button'), `${target.account.nickname} 추방`, {
                beforeClick: () => {
                    dlgPromise = armConfirm(frame).catch((err) => ({ err }));
                },
            });
            const dlg = await dlgPromise;
            if (dlg?.err) throw dlg.err;
            // 확인 창 글 예: "사람2 님을 대기방에서 추방하시겠습니까?" (frontend matching/constants/roomMessages.js buildKickConfirmMessage)
            await ctx.check(
                () => textMatches(dlg?.message, `${target.account.nickname} 님을 대기방에서 추방하시겠습니까?`),
                `추방 확인 창 문구 불일치 (실제: ${dlg?.message})`,
                { slot: hostSlot },
            );
            await dialog.waitFor({ state: 'hidden', timeout: 15_000 });
            await ctx.check(async () => !(await ctx.e2e.roomOf(target.account.uuid)), '추방 대상이 대기방에서 안 빠짐', { slot: hostSlot });
            // 12월 3일 개편으로 쫓겨난 쪽 방 목록에 '추방 안내' 양피지 창이 뜸 — 글을 확인하고 '확인'으로 닫아야 다음 입장을 누를 수 있음
            const targetFrame = await ctx.ensureFrame(targetSlot);
            const notice = targetFrame.getByRole('dialog').filter({ hasText: '추방 안내' });
            await notice.waitFor({ state: 'visible', timeout: 15_000 });
            const noticeText = await notice.innerText().catch(() => '');
            if (!noticeText.includes('방장에 의해 대기방에서 추방되었습니다.')) throw new Error(`추방 안내 글이 다름: ${noticeText}`);
            await click(targetSlot, notice.getByRole('button', { name: '확인', exact: true }), '추방 안내 확인');
            await notice.waitFor({ state: 'hidden', timeout: 15_000 });
        } catch (err) {
            await failAction(hostSlot, '참가자 추방', err);
        }
    }

    // 대기방 나가기 (손님은 '방 나가기', 방장은 방 승계를 위해 뒤로 가기 또는 삭제 옵션)
    async function leaveRoom(slotNo, { deleteRoom = false } = {}) {
        try {
            const frame = await ctx.ensureFrame(slotNo);
            const guestLeave = frame.getByRole('button', { name: '방 나가기' });
            const deleteBtn = frame.getByRole('button', { name: '방 삭제하기' });
            const hostBack = frame.getByRole('button', { name: '멀티플레이 선택으로 돌아가기' });

            if (deleteRoom && await deleteBtn.isVisible().catch(() => false)) {
                let dlgPromise = null;
                await click(slotNo, deleteBtn, '방 삭제하기', {
                    beforeClick: () => {
                        dlgPromise = armConfirm(frame).catch(() => null);
                    },
                });
                await dlgPromise;
            } else if (await guestLeave.isVisible().catch(() => false)) {
                await click(slotNo, guestLeave, '방 나가기');
            } else if (await deleteBtn.isVisible().catch(() => false)) {
                // 방장 "뒤로"는 df337724(2026-12-14)부터 방 삭제와 같음(양피지 확인 → delete_room) → 승계 나가기 길이 화면에 없음
                // 눌러 두면 확인 창에서 15초 멈춘 뒤 실패해서, 누르기 전에 까닭을 적어 바로 실패시킴
                throw new Error('방장 "뒤로"는 이제 방 삭제(확인 창)임 — 화면으로 방장 승계 나가기를 할 수 없음 (deleteRoom: true로 지우거나 장면을 바꿔야 함)');
            } else {
                await click(slotNo, hostBack, '방 나가기(승계)');
            }
            await frame.waitForURL((u) => !/\/game-matching/.test(u.pathname), { timeout: 15_000 });
        } catch (err) {
            await failAction(slotNo, '방 나가기', err);
        }
    }

    // 방장이 대기방 왼쪽 아래 "뒤로" → 방 삭제 확인 창 글 확인 → accept면 확인(방 삭제), 아니면 취소(대기방 그대로) → 창 글
    // 방장 "뒤로" = 방 삭제 (df337724, 사용자 결정 — e2e A01-E-628과 같은 흐름), 확인 창 글은 frontend matching/constants/roomMessages.js
    async function hostBackAsksDelete(slotNo, { accept = false } = {}) {
        try {
            const frame = await ctx.ensureFrame(slotNo);
            const hostBack = frame.getByRole('button', { name: '멀티플레이 선택으로 돌아가기' });
            let dlgPromise = null;
            await click(slotNo, hostBack, accept ? '뒤로 → 방 삭제 확인' : '뒤로 → 방 삭제 확인 창 취소', {
                beforeClick: () => {
                    dlgPromise = armConfirm(frame, { accept }).catch((err) => ({ err }));
                },
            });
            const dlg = await dlgPromise;
            if (dlg?.err) throw dlg.err;
            await ctx.check(
                () => textMatches(dlg?.message, '방을 삭제하면 모든 참가자가 나가게 됩니다.') && textMatches(dlg?.message, '삭제하시겠습니까?'),
                `방장 뒤로 확인 창 글 불일치 (실제: ${dlg?.message})`,
                { slot: slotNo },
            );
            if (accept) await frame.waitForURL((u) => !/\/game-matching/.test(u.pathname), { timeout: 15_000 });
            else await ctx.check(() => /\/game-matching/.test(frame.url()), '취소했는데 대기방을 벗어남', { slot: slotNo });
            return dlg?.message ?? '';
        } catch (err) {
            await failAction(slotNo, '방장 뒤로(방 삭제 확인 창)', err);
            return null;
        }
    }

    // 역할 예약 뒤 게임시작 클릭 → 전원 인게임 진입 확인 + 하단 바 동기화
    async function startGame(hostSlot, rolesBySlot = ctx.story.roles) {
        try {
            await ctx.beat(0);
            const host = ctx.slot(hostSlot);
            const frame = await ctx.ensureFrame(hostSlot);
            const room = await ctx.e2e.roomOf(host.account.uuid);
            if (!room?.roomId) throw new Error('대기방 정보를 못 찾음');

            const seatedUuids = new Set((room.players ?? []).map((p) => p.uuid));
            const presets = {};
            for (const [slotKey, role] of Object.entries(rolesBySlot ?? {})) {
                const n = Number(slotKey);
                if (!Number.isInteger(n) || n < 1) continue;
                const u = ctx.slot(n).account.uuid;
                if (seatedUuids.size === 0 || seatedUuids.has(u)) presets[u] = role;
            }
            if (Object.keys(presets).length > 0) {
                await ctx.e2e.setRoles(presets, { roomId: room.roomId });
            }

            await click(hostSlot, frame.getByRole('button', { name: '게임시작' }), '게임시작');

            const participantSlots = [];
            const seenParticipantUuids = new Set();
            for (const [n, entry] of ctx.slotEntries.entries()) {
                if (entry.reassigned) continue;
                const uuid = entry.account?.uuid;
                if (seatedUuids.size === 0 ? n <= ctx.story.playerCount : (seatedUuids.has(uuid) && !seenParticipantUuids.has(uuid))) {
                    if (uuid) seenParticipantUuids.add(uuid);
                    participantSlots.push(n);
                }
            }
            for (const n of participantSlots) {
                const f = await ctx.ensureFrame(n);
                await f.waitForURL(/\/ingame/, { timeout: 25_000 });
            }

            let gameSummary = null;
            await ctx.check(async () => {
                gameSummary = await ctx.e2e.gameOf(host.account.uuid);
                return Boolean(gameSummary?.gameId);
            }, '시작된 판 정보를 서버에서 못 찾음', { slot: hostSlot });

            ctx.syncPlayersFromGame(gameSummary);
            return gameSummary.gameId;
        } catch (err) {
            await failAction(hostSlot, '게임 시작', err);
            return null;
        }
    }

    // 역할 공개 창 보임 확인 (close=true면 확인 클릭해 닫음)
    async function inspectRoleReveal(slotNo, { close = false } = {}) {
        try {
            const frame = await ctx.ensureFrame(slotNo);
            const dialog = frame.getByRole('dialog', { name: '내 역할 보기' });
            await dialog.waitFor({ state: 'visible', timeout: 20_000 });
            await ctx.focus(slotNo);
            const texts = await dialog.getByRole('paragraph').allInnerTexts();
            await ctx.beat(ctx.selfcheck ? 40 : 500);
            if (close) {
                await click(slotNo, dialog.getByRole('button', { name: '확인' }), '역할 확인');
                await dialog.waitFor({ state: 'hidden', timeout: 10_000 }).catch(() => {});
            }
            return texts;
        } catch (err) {
            await failAction(slotNo, '내 역할 보기', err);
            return [];
        }
    }

    // 처형 추방·살해 영상 덮개가 남아 있으면 건너뛰기/확인 뒤 모두 끝날 때까지 대기
    async function waitStageOverlays(list, timeoutMs = 35_000) {
        const deadline = Date.now() + timeoutMs;
        let sawStageOverlay = false;
        while (Date.now() < deadline) {
            let anyVisible = false;
            for (const n of list) {
                const f = await ctx.ensureFrame(n);
                const exp = f.locator('[data-ingame-tribunal-expulsion]').last();
                if ((await exp.count().catch(() => 0)) > 0 && await exp.isVisible().catch(() => false)) {
                    anyVisible = true;
                    sawStageOverlay = true;
                    const skip = exp.getByRole('button', { name: '건너뛰기' });
                    if (await skip.isVisible().catch(() => false)) await skip.evaluate((el) => el.click()).catch(() => {});
                    else await exp.evaluate((el) => el.click()).catch(() => {});
                }
                const kill = f.locator('[data-ingame-night-success-kill]').last();
                if ((await kill.count().catch(() => 0)) > 0 && await kill.isVisible().catch(() => false)) {
                    anyVisible = true;
                    sawStageOverlay = true;
                    const skipKill = kill.getByRole('button', { name: '건너뛰기' });
                    if (await skipKill.isVisible().catch(() => false)) await skipKill.evaluate((el) => el.click()).catch(() => {});
                }
                const killedOk = f.locator('[data-ingame-dawn-report="KILLED"]').getByRole('button', { name: '확인', exact: true });
                if (await killedOk.isVisible().catch(() => false)) {
                    anyVisible = true;
                    sawStageOverlay = true;
                    await killedOk.evaluate((el) => el.click()).catch(() => {});
                }
            }
            if (!anyVisible) break;
            await sleep(150);
        }
        if (sawStageOverlay) await sleep(150);
    }

    // 한 칸의 연출 창·사망 후 선택 한 바퀴 닫기
    async function clearOverlaysOnSlot(slotNo, { keepWatching, quietDawn, keepRoleReveal = false }) {
        const frame = await ctx.ensureFrame(slotNo);
        for (let round = 0; round < 4; round += 1) {
            let closedAny = false;
            if (quietDawn) {
                const quietOk = frame.locator('[data-ingame-dawn-report="QUIET"]').getByRole('button', { name: '확인', exact: true });
                if (await quietOk.isVisible().catch(() => false)) {
                    await quietOk.evaluate((el) => el.click()).catch(() => {});
                    closedAny = true;
                }
            }
            const skipKill = frame.locator('[data-ingame-night-success-kill]').getByRole('button', { name: '건너뛰기', exact: true });
            if (await skipKill.isVisible().catch(() => false)) {
                await skipKill.evaluate((el) => el.click()).catch(() => {});
                closedAny = true;
            }
            const killedOk = frame.locator('[data-ingame-dawn-report="KILLED"]').getByRole('button', { name: '확인', exact: true });
            if (await killedOk.isVisible().catch(() => false)) {
                await killedOk.evaluate((el) => el.click()).catch(() => {});
                closedAny = true;
            }
            for (const name of OVERLAY_DIALOGS) {
                if (keepRoleReveal && name === '내 역할 보기') continue;
                const dlg = frame.getByRole('dialog', { name, exact: true });
                if (!(await dlg.isVisible().catch(() => false))) continue;
                await dlg.getByRole('button', { name: '확인' }).evaluate((el) => el.click()).catch(() => {});
                closedAny = true;
            }
            if (keepWatching) {
                const dead = frame.getByRole('dialog', { name: '사망 후 선택' });
                if (await dead.isVisible().catch(() => false)) {
                    await dead.getByRole('button', { name: '관전 계속하기' }).evaluate((el) => el.click()).catch(() => {});
                    closedAny = true;
                }
            }
            if (!closedAny) break;
            await sleep(80);
        }
    }

    // 여러 칸의 연출 덮개 창 일괄 정리
    async function clearOverlays(slotNumbers, { keepWatching = true, quietDawn = true } = {}) {
        const list = Array.isArray(slotNumbers)
            ? slotNumbers
            : (typeof slotNumbers === 'number' ? [slotNumbers] : ctx.slots());
        try {
            await ctx.beat(0);
            await waitStageOverlays(list);
            for (const n of list) {
                await clearOverlaysOnSlot(n, { keepWatching, quietDawn });
            }
        } catch (err) {
            await failAction(list[0] ?? 1, '안내 창 닫기', err);
        }
    }

    // 채팅 입력·보내기 (잠긴 상태와 글자 수 제한 차단 확인 포함)
    async function say(slotNo, text, { expectBlocked = false } = {}) {
        try {
            await ctx.beat(0);
            const frame = await ctx.ensureFrame(slotNo);
            await switchFocus(slotNo);

            if (!expectBlocked) {
                await waitStageOverlays([slotNo]);
                await clearOverlaysOnSlot(slotNo, { keepWatching: true, quietDawn: true, keepRoleReveal: true });
            }

            const nightClosed = frame.locator('[data-night-chat-closed]');
            const input = frame.getByRole('textbox', { name: '채팅 입력' });
            const logBox = frame.getByRole('log', { name: '채팅 내역' });

            if (await nightClosed.isVisible().catch(() => false)) {
                if (!expectBlocked) throw new Error('밤 귀족 채팅 잠금 상태라 보낼 수 없음');
                await ctx.beat(ctx.selfcheck ? 40 : 400);
                return;
            }

            await input.waitFor({ state: 'visible', timeout: 15_000 });
            if (await input.isDisabled().catch(() => false)) {
                if (!expectBlocked) throw new Error('채팅 입력칸이 잠겨 있어 보낼 수 없음');
                await ctx.beat(ctx.selfcheck ? 40 : 400);
                return;
            }

            await fill(slotNo, input, text, '채팅 입력');
            await click(slotNo, frame.getByRole('button', { name: '채팅 보내기' }), '채팅 보내기');

            if (expectBlocked) {
                await ctx.check(async () => {
                    const errText = await frame.locator('aside[aria-label="채팅"] [role="alert"]').innerText().catch(() => '');
                    const logText = await logBox.innerText().catch(() => '');
                    return Boolean(errText.trim()) || !logText.includes(text);
                }, `채팅 차단이 동작하지 않음: ${text}`, { slot: slotNo });
                return;
            }

            await ctx.check(async () => {
                const logText = await logBox.innerText().catch(() => '');
                return logText.includes(text);
            }, `보낸 채팅이 내역에 안 뜸: ${text}`, { slot: slotNo });
        } catch (err) {
            await failAction(slotNo, '채팅 보내기', err);
        }
    }

    // 산 칸들이 차례로 '투표 시작 준비' 클릭
    async function readyForVote(slotNumbers) {
        const list = Array.isArray(slotNumbers) ? slotNumbers : ctx.slots();
        await waitStageOverlays(list);
        for (const n of list) {
            try {
                await clearOverlaysOnSlot(n, { keepWatching: true, quietDawn: true });
                const frame = await ctx.ensureFrame(n);
                const btn = frame.getByRole('button', { name: '투표 시작 준비' });
                if (await btn.isVisible().catch(() => false)) {
                    await click(n, btn, '투표 시작 준비');
                }
            } catch (err) {
                await failAction(n, '투표 시작 준비', err);
            }
        }
    }

    // 낮 투표 카드 클릭 → '투표하기'
    async function voteCard(voterSlot, targetSlot) {
        try {
            await waitStageOverlays([voterSlot]);
            await clearOverlaysOnSlot(voterSlot, { keepWatching: true, quietDawn: true });
            const frame = await ctx.ensureFrame(voterSlot);
            const targetNick = ctx.slot(targetSlot).account.nickname;
            await click(voterSlot, cardLocator(frame, targetNick), `${targetNick} 선택`);
            const menu = frame.getByRole('menu', { name: '플레이어 행동' });
            await menu.waitFor({ state: 'visible', timeout: 10_000 });
            await click(voterSlot, menu.getByRole('menuitem', { name: '투표하기', exact: true }), '투표하기');
            await menu.waitFor({ state: 'hidden', timeout: 10_000 });
        } catch (err) {
            await failAction(voterSlot, `${targetSlot}번 투표`, err);
        }
    }

    // 낮 투표 취소 카드 클릭 → '투표취소'
    async function cancelVoteCard(voterSlot, targetSlot) {
        try {
            await waitStageOverlays([voterSlot]);
            await clearOverlaysOnSlot(voterSlot, { keepWatching: true, quietDawn: true });
            const frame = await ctx.ensureFrame(voterSlot);
            const targetNick = ctx.slot(targetSlot).account.nickname;
            await click(voterSlot, cardLocator(frame, targetNick), `${targetNick} 선택`);
            const menu = frame.getByRole('menu', { name: '플레이어 행동' });
            await menu.waitFor({ state: 'visible', timeout: 10_000 });
            await click(voterSlot, menu.getByRole('menuitem', { name: '투표취소', exact: true }), '투표취소');
            await menu.waitFor({ state: 'hidden', timeout: 10_000 });
        } catch (err) {
            await failAction(voterSlot, `${targetSlot}번 투표취소`, err);
        }
    }

    // 낮 투표 '기권' 클릭
    async function abstain(slotNo) {
        try {
            await waitStageOverlays([slotNo]);
            await clearOverlaysOnSlot(slotNo, { keepWatching: true, quietDawn: true });
            const frame = await ctx.ensureFrame(slotNo);
            await click(slotNo, frame.getByRole('button', { name: '기권' }), '기권');
        } catch (err) {
            await failAction(slotNo, '기권', err);
        }
    }

    // '투표 현황' 열기
    async function openVoteStatus(slotNo) {
        try {
            const frame = await ctx.ensureFrame(slotNo);
            await click(slotNo, frame.getByRole('button', { name: '투표 현황 열기' }), '투표 현황');
            await frame.getByRole('dialog', { name: '투표 현황' }).waitFor({ state: 'visible', timeout: 10_000 });
        } catch (err) {
            await failAction(slotNo, '투표 현황 열기', err);
        }
    }

    // '투표 현황' 닫기
    async function closeVoteStatus(slotNo) {
        try {
            const frame = await ctx.ensureFrame(slotNo);
            const dialog = frame.getByRole('dialog', { name: '투표 현황' });
            if (!(await dialog.isVisible().catch(() => false))) return;
            await click(slotNo, dialog.getByRole('button', { name: '투표 현황 닫기' }), '투표 현황 닫기');
            await dialog.waitFor({ state: 'hidden', timeout: 10_000 });
        } catch (err) {
            await failAction(slotNo, '투표 현황 닫기', err);
        }
    }

    // 재판 연출 '최후의 반론 채팅' 입력·전송
    async function tribunalSay(slotNo, text) {
        try {
            await ctx.beat(0);
            const frame = await ctx.ensureFrame(slotNo);
            const panel = frame.locator('[aria-label="최후의 반론 채팅"]');
            const input = panel.getByRole('textbox', { name: '채팅 입력' });
            await input.waitFor({ state: 'visible', timeout: 15_000 });
            await fill(slotNo, input, text, '반론 채팅');
            await click(slotNo, panel.getByRole('button', { name: '채팅 보내기' }), '채팅 보내기');
            await ctx.check(async () => {
                const logText = await panel.getByRole('log', { name: '채팅 내역' }).innerText().catch(() => '');
                return logText.includes(text);
            }, `재판 채팅이 내역에 안 뜸: ${text}`, { slot: slotNo });
        } catch (err) {
            await failAction(slotNo, '최후의 반론 채팅', err);
        }
    }

    // 재판 창 '유죄' / '무죄' 투표
    async function tribunalVote(slotNo, vote) {
        const label = (vote === 'GUILTY' || vote === '유죄') ? '유죄' : '무죄';
        try {
            const frame = await ctx.ensureFrame(slotNo);
            const dialog = frame.getByRole('dialog', { name: '재판', exact: true });
            await dialog.waitFor({ state: 'visible', timeout: 15_000 });
            await click(slotNo, dialog.getByRole('button', { name: label, exact: true }), label);
            await dialog.getByText('투표가 완료되었습니다.', { exact: true }).waitFor({ state: 'visible', timeout: 10_000 });
        } catch (err) {
            await failAction(slotNo, `재판 ${label}`, err);
        }
    }

    // 밤 능력 대상 카드 클릭 → 메뉴에서 '암살'·'보호'·'조사'·'확인' 클릭
    async function nightAct(actorSlot, targetSlot, actionLabel) {
        try {
            await waitStageOverlays([actorSlot]);
            await clearOverlaysOnSlot(actorSlot, { keepWatching: true, quietDawn: true });
            const frame = await ctx.ensureFrame(actorSlot);
            const targetNick = ctx.slot(targetSlot).account.nickname;
            const card = actorSlot === targetSlot
                ? selfCardLocator(frame, targetNick)
                : cardLocator(frame, targetNick);

            await click(actorSlot, card, `${targetNick} 선택`);
            const menu = frame.getByRole('menu', { name: '플레이어 행동' });
            await menu.waitFor({ state: 'visible', timeout: 10_000 });
            const item = menu.getByRole('menuitem', { name: new RegExp(`(?:^|\\s)${escapeRe(actionLabel)}$`) });
            await click(actorSlot, item, actionLabel);
            await menu.waitFor({ state: 'hidden', timeout: 10_000 });
        } catch (err) {
            await failAction(actorSlot, `밤 행동(${actionLabel})`, err);
        }
    }

    // 판 중 게임 나가기 (사망 후 선택 창 또는 상단 컨트롤 → 확인 창 검증)
    async function leaveGame(slotNo, { expectConfirmText } = {}) {
        try {
            const frame = await ctx.ensureFrame(slotNo);
            const deadDialog = frame.getByRole('dialog', { name: '사망 후 선택' });
            let btn;
            if (await deadDialog.isVisible().catch(() => false)) {
                btn = deadDialog.getByRole('button', { name: '게임 나가기' });
            } else {
                await clearOverlaysOnSlot(slotNo, { keepWatching: false, quietDawn: true });
                const topBtn = frame.locator('[aria-label="인게임 컨트롤"] button[aria-label="게임 나가기"]');
                btn = (await topBtn.count()) > 0
                    ? topBtn
                    : frame.getByRole('button', { name: '게임 나가기', exact: true });
            }

            const tribunalCovered = await frame.locator('[data-ingame-tribunal-presentation]').isVisible().catch(() => false);
            let dlgPromise = null;
            await click(slotNo, btn, '게임 나가기', {
                domClick: tribunalCovered,
                beforeClick: () => {
                    dlgPromise = armConfirm(frame).catch((err) => ({ err }));
                },
            });
            if (!dlgPromise) return;
            const dlg = await dlgPromise;
            if (dlg?.err) throw dlg.err;

            if (expectConfirmText) {
                await ctx.check(
                    () => textMatches(dlg.message, expectConfirmText),
                    `나가기 확인 창 문구 불일치 (기대: ${expectConfirmText}, 실제: ${dlg.message})`,
                    { slot: slotNo },
                );
            }

            await frame.waitForURL((u) => !/\/ingame/.test(u.pathname), { timeout: 15_000 });
            const prev = ctx.server.getDirectorState().players.find((p) => p.slot === slotNo);
            ctx.setPlayerStatus(slotNo, { status: prev?.status === 'dead' ? 'dead' : 'out' });
        } catch (err) {
            await failAction(slotNo, '게임 나가기', err);
        }
    }

    // 두 칸 사이 친구 신청 → 수락으로 즉시 친구 성립
    async function befriend(slotA, slotB) {
        try {
            await ctx.beat(0);
            const a = ctx.slot(slotA);
            const b = ctx.slot(slotB);
            const frameA = await ctx.ensureFrame(slotA);
            const frameB = await ctx.ensureFrame(slotB);
            if (!frameA.url().startsWith(a.url)) await goto(slotA, '/lobby');
            if (!frameB.url().startsWith(b.url)) await goto(slotB, '/lobby');

            const reqRes = await frameA.evaluate(async (receiverId) => {
                const r = await fetch('/friends/requests', {
                    method: 'POST',
                    credentials: 'include',
                    headers: { 'content-type': 'application/json' },
                    body: JSON.stringify({ receiverId }),
                });
                const body = await r.json().catch(() => ({}));
                return { ok: r.ok, status: r.status, body };
            }, b.account.uuid);

            if (!reqRes.ok && reqRes.status !== 409) {
                throw new Error(`친구 신청 실패 ${reqRes.status}: ${reqRes.body?.message ?? ''}`);
            }

            const accRes = await frameB.evaluate(async (senderUuid) => {
                const inc = await fetch('/friends/requests/incoming', { credentials: 'include' });
                const incJson = await inc.json().catch(() => ({}));
                const list = Array.isArray(incJson?.data) ? incJson.data : [];
                const row = list.find((x) => x.id === senderUuid || x.requesterId === senderUuid);
                if (!row) {
                    const fr = await fetch('/friends', { credentials: 'include' });
                    const frJson = await fr.json().catch(() => ({}));
                    const friends = Array.isArray(frJson?.data) ? frJson.data : [];
                    if (friends.some((f) => f.id === senderUuid || f.uuid === senderUuid)) return { ok: true, already: true };
                    return { ok: false, message: '받은 친구 신청 없음' };
                }
                const put = await fetch(`/friends/requests/${row.request_id}/accept`, {
                    method: 'PUT',
                    credentials: 'include',
                });
                const putJson = await put.json().catch(() => ({}));
                return { ok: put.ok, message: putJson?.message ?? '' };
            }, a.account.uuid);

            if (!accRes.ok) throw new Error(`친구 수락 실패: ${accRes.message}`);
        } catch (err) {
            await failAction(slotA, `${slotA}-${slotB}번 친구 맺기`, err);
        }
    }

    // 대기방 '친구초대' 창을 열어 대상 친구 초대 단추 클릭
    async function inviteFriendFromWaitingRoom(hostSlot, targetSlot) {
        try {
            const frame = await ctx.ensureFrame(hostSlot);
            const target = ctx.slot(targetSlot);
            const modal = frame.getByRole('dialog', { name: '친구초대', exact: true });
            if (!(await modal.isVisible().catch(() => false))) {
                await click(hostSlot, frame.getByRole('button', { name: '친구 초대', exact: true }), '친구 초대');
                await modal.waitFor({ state: 'visible', timeout: 15_000 });
            }
            const inviteBtn = modal.getByRole('button', { name: `${target.account.nickname} 게임 초대`, exact: true });
            await click(hostSlot, inviteBtn, `${target.account.nickname} 초대`);
        } catch (err) {
            await failAction(hostSlot, '친구 초대', err);
        }
    }

    // 소켓을 즉시 끊어 연결 끊김 상태 재현
    async function disconnectSlot(slotNo) {
        try {
            await ctx.beat(0);
            const frame = await ctx.ensureFrame(slotNo);
            await frame.goto('about:blank');
            await ctx.beat(ctx.selfcheck ? 40 : 400);
        } catch (err) {
            await failAction(slotNo, '연결 끊기', err);
        }
    }

    // 현재 화면을 유지한 채 소켓 네트워크만 끊고 자동 재연결까지 대기 (/gameresult 끊김 재현용)
    async function dropAndRestoreSocketOnPage(slotNo, { waitDroppedFn, reconnectTimeoutMs = 15_000 } = {}) {
        try {
            await ctx.beat(0);
            const seqBefore = ctx.server.slotSocketSeq?.(slotNo) ?? 0;
            ctx.server.cutSlotNetwork?.(slotNo);
            if (typeof waitDroppedFn === 'function') {
                await ctx.check(waitDroppedFn, '소켓 끊김 반영 대기 실패', { slot: slotNo });
            } else {
                await ctx.beat(ctx.selfcheck ? 80 : 600);
            }
            ctx.server.restoreSlotNetwork?.(slotNo);

            if (typeof ctx.server.slotSocketSeq === 'function') {
                const deadline = Date.now() + reconnectTimeoutMs;
                while (Date.now() < deadline) {
                    if (ctx.server.slotSocketSeq(slotNo) > seqBefore) break;
                    await sleep(150);
                }
            }
            await sleep(350);
            await ctx.beat(ctx.selfcheck ? 40 : 400);
        } catch (err) {
            ctx.server.restoreSlotNetwork?.(slotNo);
            await failAction(slotNo, '네트워크 순단·재연결', err);
        }
    }

    // 로비로 재접속해 진행 중인 판 화면(/ingame) 자동 복귀까지 대기
    async function reconnectSlot(slotNo) {
        try {
            await ctx.beat(0);
            const frame = await ctx.ensureFrame(slotNo);
            await goto(slotNo, '/lobby');
            await frame.waitForURL(/\/ingame/, { timeout: 20_000 });
            await ctx.beat(ctx.selfcheck ? 40 : 400);
        } catch (err) {
            await failAction(slotNo, '재접속 복귀', err);
        }
    }

    // 결과 화면 인트로 영상이 멈춰 건너뛰기 단추가 보이면 넘김
    async function passResultIntro(slotNo, frame) {
        const board = frame.getByRole('region', { name: '가면무도회 참가자 정체' });
        const noRes = frame.getByText('게임 결과를 확인할 수 없습니다', { exact: true });
        const skip = frame.getByRole('button', { name: '건너뛰기' });
        const deadline = Date.now() + 30_000;
        while (Date.now() < deadline) {
            if (await board.isVisible().catch(() => false)) return;
            if (await noRes.isVisible().catch(() => false)) return;
            if (await skip.isVisible().catch(() => false)) {
                await clickFast(slotNo, skip, '결과 영상 건너뛰기').catch(() => {});
            }
            await sleep(200);
        }
    }

    // /gameresult에서 '대기방으로' 클릭 (오류 안내 기대 또는 대기방 이동 확인)
    async function returnToRoom(slotNo, { expectErrorText } = {}) {
        try {
            const frame = await ctx.ensureFrame(slotNo);
            await frame.waitForURL(/\/gameresult/, { timeout: 25_000 });
            await passResultIntro(slotNo, frame);

            const btn = frame.getByRole('button', { name: '대기방으로' });
            await btn.waitFor({ state: 'visible', timeout: 15_000 });
            await click(slotNo, btn, '대기방으로');

            if (expectErrorText) {
                const noticeLoc = frame.getByTestId('result-leave-notice');
                await ctx.check(async () => {
                    const notice = await noticeLoc.innerText().catch(() => '');
                    if (textMatches(notice, expectErrorText)) return true;
                    // 네트워크 복구 직후 첫 클릭에 아직 재연결 전 안내가 뜨면 잠깐 뒤 다시 눌러 서버 거절 확인
                    if (notice.includes('연결이 끊겨 대기방으로 가지 못했습니다') && await btn.isEnabled().catch(() => false)) {
                        await sleep(350);
                        await btn.evaluate((el) => el.click()).catch(() => {});
                    }
                    return false;
                }, `대기방 복귀 오류 안내 불일치 (기대: ${expectErrorText})`, { slot: slotNo });
                return;
            }

            await frame.waitForURL(/\/game-matching/, { timeout: 20_000 });
            ctx.setPlayerStatus(slotNo, { status: 'lobby' });
        } catch (err) {
            await failAction(slotNo, '대기방으로', err);
        }
    }

    // /gameresult에서 '로비로' 클릭 → 확인 창 검증·수락 → /lobby 이동 대기
    async function exitResultToLobby(slotNo, { expectConfirmText } = {}) {
        try {
            const frame = await ctx.ensureFrame(slotNo);
            await frame.waitForURL(/\/gameresult/, { timeout: 25_000 });
            await passResultIntro(slotNo, frame);

            const btn = frame.getByRole('button', { name: '로비로', exact: true });
            await btn.waitFor({ state: 'visible', timeout: 15_000 });
            let dlgPromise = null;
            await click(slotNo, btn, '로비로', {
                beforeClick: () => {
                    dlgPromise = armConfirm(frame).catch((err) => ({ err }));
                },
            });
            if (!dlgPromise) return;
            const dlg = await dlgPromise;
            if (dlg?.err) throw dlg.err;

            if (expectConfirmText) {
                await ctx.check(
                    () => textMatches(dlg.message, expectConfirmText),
                    `로비 이동 확인 문구 불일치 (기대: ${expectConfirmText}, 실제: ${dlg.message})`,
                    { slot: slotNo },
                );
            }

            await frame.waitForURL(/\/lobby/, { timeout: 15_000 });
            await skipIntroIfShown(frame, 2000);
            ctx.setPlayerStatus(slotNo, { status: 'lobby' });
        } catch (err) {
            await failAction(slotNo, '로비로', err);
        }
    }

    return {
        click,
        fill,
        goto,
        reload,
        loginAll,
        reloginSlot,
        createRoom,
        joinByCode,
        joinPublicRoom,
        ready,
        unready,
        updateRoomSettings,
        kickFromRoom,
        leaveRoom,
        hostBackAsksDelete,
        startGame,
        inspectRoleReveal,
        clearOverlays,
        say,
        readyForVote,
        voteCard,
        cancelVoteCard,
        abstain,
        openVoteStatus,
        closeVoteStatus,
        tribunalSay,
        tribunalVote,
        nightAct,
        leaveGame,
        befriend,
        inviteFriendFromWaitingRoom,
        disconnectSlot,
        dropAndRestoreSocketOnPage,
        reconnectSlot,
        returnToRoom,
        exitResultToLobby,
    };
};
