'use strict';

// 관람 감독 엔진 파일 — 스토리 순서대로 장면을 돌리고 일시정지·배속·스토리 전환·오류 멈춤을 다룸
// start.js가 부르고 episodes/ep01~06.js에 ctx와 ctx.act를 넘김
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const createActions = require('./actions');

const REPO_DIR = path.join(__dirname, '..', '..', '..');
const E2E_DIR = path.join(REPO_DIR, 'e2e');
const SHOTS_DIR = path.join(__dirname, '..', '.run', 'theater', 'shots');
const EPISODES_DIR = path.join(__dirname, 'episodes');

const ROLE_LABELS = Object.freeze({
    JOKER: '광대',
    CITIZEN: '귀족',
    DOCTOR: '의사',
    GUARD: '경비원',
    WITCH_HUNTER: '마녀사냥꾼',
});

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const firstLine = (err) => String(err?.message ?? err ?? '알 수 없는 오류').split('\n')[0].slice(0, 300);
const fromE2e = (rel) => require(path.join(E2E_DIR, rel));

// 드롭다운에서 다른 스토리를 골랐을 때 즉시 갈아타기 위한 전용 예외
class StorySwitchError extends Error {
    constructor(storyId) {
        super(`스토리 전환: ${storyId}`);
        this.name = 'StorySwitchError';
        this.code = 'STORY_SWITCH';
        this.storyId = String(storyId);
    }
}

// return 없는 검증 블록(expect 등)인지 판별 — 반환값 undefined를 통과로 볼지 결정
function isVoidAssertionFn(fn) {
    const src = Function.prototype.toString.call(fn);
    if (/\b(expect|assert)\s*\(/.test(src)) return true;
    return (/=>\s*\{|\bfunction\b[^{]*\{/.test(src) && !/\breturn\b/.test(src));
}

// 읽기 쉬운 2~8자 한글 닉네임 생성 (자리 번호 표시용)
function makeSlotNickname(slotNo) {
    const prefix = `관${slotNo}`;
    const hex = crypto.randomBytes(4).toString('hex');
    return `${prefix}${hex}`.slice(0, 8);
}

// 스토리 하나용 계정 묶음 생성과 정리 추적기 만들기
function makeTrackedAccounts(rawAccounts, allCreatedUuids, storyCreatedUuids) {
    const remember = (acc) => {
        if (acc?.uuid) {
            allCreatedUuids.add(acc.uuid);
            storyCreatedUuids.add(acc.uuid);
        }
        return acc;
    };

    return {
        ...rawAccounts,
        async createAccount(options = {}) {
            const acc = await rawAccounts.createAccount(options);
            return remember(acc);
        },
        async createAccounts(count, options = {}) {
            const list = await rawAccounts.createAccounts(count, options);
            list.forEach(remember);
            return list;
        },
        // 자리 번호가 앞에 붙는 관람용 계정 하나 만들기 (중복 시 기본 무작위로 대체)
        async createSlotAccount(slotNo) {
            for (let i = 0; i < 3; i += 1) {
                try {
                    const acc = await rawAccounts.createAccount({ nickname: makeSlotNickname(slotNo) });
                    return remember(acc);
                } catch { /* 닉네임 겹침이면 다시 시도 */ }
            }
            const fallback = await rawAccounts.createAccount();
            return remember(fallback);
        },
    };
}

// 겉 화면 대화상자(alert·confirm) 가로채기 — 대기 중인 액션에 문구를 넘기고 창이 멈추지 않게 막기
function attachDialogManager(shellPage) {
    const waiters = [];
    const recentAlerts = [];

    const onDialog = (dialog) => {
        const entry = { type: dialog.type(), message: dialog.message(), at: Date.now() };
        const waiter = waiters.shift();
        if (waiter) {
            const accept = waiter.accept !== false;
            (accept ? dialog.accept() : dialog.dismiss()).catch(() => {}).finally(() => waiter.resolve(entry));
            return;
        }
        recentAlerts.push(entry);
        if (recentAlerts.length > 30) recentAlerts.shift();
        dialog.accept().catch(() => {});
    };

    shellPage.on('dialog', onDialog);

    return {
        // 돌려주는 약속에 cancel()이 붙음: 기다림을 거둠 (양피지 확인 창이 먼저 떠서 브라우저 창을 더 안 기다릴 때, 뒤에 뜨는 알림을 가로채지 않게)
        waitNext({ accept = true, timeoutMs = 15000 } = {}) {
            let cancel = () => {};
            const promise = new Promise((resolve, reject) => {
                const waiter = {
                    accept,
                    resolve: (entry) => { clearTimeout(timer); resolve(entry); },
                };
                const drop = () => {
                    const idx = waiters.indexOf(waiter);
                    if (idx !== -1) waiters.splice(idx, 1);
                };
                const timer = setTimeout(() => {
                    drop();
                    reject(new Error(`확인·알림 창이 안 뜸 (${timeoutMs}ms)`));
                }, timeoutMs);
                cancel = () => { clearTimeout(timer); drop(); };
                waiters.push(waiter);
            });
            promise.cancel = cancel;
            return promise;
        },
        consumeRecentAlert(sinceAt = 0) {
            return [...recentAlerts].reverse().find((a) => a.at >= sinceAt) ?? null;
        },
        detach() {
            shellPage.off('dialog', onDialog);
        },
    };
}

// 감독 엔진 인스턴스 생성 — start.js가 켜고 스토리 목록을 차례로 돌림
function createDirector({ server, shellPage, context, stories, selfcheck = false, speed = 1, log = console.log }) {
    const rawAccounts = fromE2e('helpers/accounts');
    const { e2e, internal } = fromE2e('helpers/internal');
    const db = fromE2e('helpers/db');

    fs.mkdirSync(SHOTS_DIR, { recursive: true });

    const allCreatedUuids = new Set();
    const dialogs = attachDialogManager(shellPage);
    let closed = false;

    const controlWaiters = new Set();
    const wakeControlWaiters = () => {
        for (const fn of [...controlWaiters]) fn();
    };
    const offControl = server.onControl(() => wakeControlWaiters());

    // 제어 상태 바뀜을 잠깐 기다림 (일시정지 해제·스토리 전환 즉시 반응)
    const waitControlTick = (ms) => new Promise((resolve) => {
        let timer;
        const done = () => {
            clearTimeout(timer);
            controlWaiters.delete(done);
            resolve();
        };
        controlWaiters.add(done);
        timer = setTimeout(done, ms);
    });

    // 지금 스토리 ID로 실행 파일 경로 찾기 (episodes/ep01.js 등)
    const episodeFileFor = (story) => {
        const padded = String(story.id).trim().padStart(2, '0');
        const byId = path.join(EPISODES_DIR, `ep${padded}.js`);
        if (fs.existsSync(byId)) return byId;
        throw new Error(`에피소드 파일 없음: ${byId}`);
    };

    // 겉 화면에 필요한 수만큼 iframe이 뜨고 로딩될 때까지 기다림
    async function syncSlotFrames(totalSlots, slotEntries) {
        const deadline = Date.now() + 30_000;
        for (let n = 1; n <= totalSlots; n += 1) {
            const url = server.slotUrl(n);
            const cellFrame = shellPage.locator(`.cell[data-slot="${n}"] iframe`);
            const remain = Math.max(1000, deadline - Date.now());
            await cellFrame.waitFor({ state: 'attached', timeout: remain });
            const handle = await cellFrame.elementHandle({ timeout: remain });
            const frame = await handle?.contentFrame();
            if (!frame) throw new Error(`${n}번 iframe 핸들 못 찾음`);
            if (!frame.url().startsWith(url)) {
                await frame.goto(`${url}/`, { waitUntil: 'domcontentloaded', timeout: 20_000 });
            } else {
                await frame.waitForFunction(() => document.readyState !== 'loading', null, { timeout: 15_000 }).catch(() => {});
            }
            await frame.evaluate(() => {
                try { localStorage.clear(); sessionStorage.clear(); } catch { /* 저장소 제한 무시 */ }
            }).catch(() => {});
            slotEntries.get(n).frame = frame;
        }
    }

    // 스토리 하나 실행용 ctx 조립 뒤 episodes/epXX.js 호출
    async function runStory(story) {
        const totalSlots = story.playerCount + (Number(story.extraPlayers) || 0);
        const storyCreatedUuids = new Set();
        const trackedAccounts = makeTrackedAccounts(rawAccounts, allCreatedUuids, storyCreatedUuids);
        const slotEntries = new Map();
        const playerBars = new Map();

        // 하단 참가자 띠 상태 조립해 서버 상태로 밀기
        const pushPlayers = () => {
            const list = [];
            for (let n = 1; n <= totalSlots; n += 1) {
                const row = playerBars.get(n);
                if (row) list.push({ ...row });
            }
            server.patchDirectorState({ players: list });
        };

        for (let n = 1; n <= totalSlots; n += 1) {
            const acc = await trackedAccounts.createSlotAccount(n);
            const roleCode = story.roles?.[String(n)] || (n > story.playerCount ? '보조' : 'CITIZEN');
            slotEntries.set(n, {
                slot: n,
                account: acc,
                frame: null,
                url: server.slotUrl(n),
                role: roleCode,
            });
            playerBars.set(n, {
                slot: n,
                nickname: acc.nickname,
                role: ROLE_LABELS[roleCode] || roleCode,
                status: 'lobby',
            });
        }

        // 이전 스토리 쿠키·상태 비우고 현재 편 메타데이터 세팅
        await context.clearCookies().catch(() => {});
        server.patchDirectorState({
            storyId: story.id,
            storyTitle: story.title,
            count: totalSlots,
            sceneNo: 0,
            totalScenes: story.scenes.length,
            subtitle: `${story.title} 준비 중…`,
            expectText: '',
            actingSlot: 1,
            cameraSlot: 1,
            paused: false,
            pauseReason: null,
            errorText: null,
            requestedStoryId: null,
            players: [...playerBars.values()],
        });

        await syncSlotFrames(totalSlots, slotEntries);

        let currentSceneNo = 0;

        // 일시정지·스토리 전환 요청 확인 (사용자 제어에 즉시 반응)
        const checkState = () => {
            if (closed) throw new Error('브라우저가 닫힘');
            const st = server.getDirectorState();
            if (st.requestedStoryId && st.requestedStoryId !== story.id) {
                throw new StorySwitchError(st.requestedStoryId);
            }
            if (st.requestedStoryId === story.id) {
                server.patchDirectorState({ requestedStoryId: null });
            }
            return st;
        };

        // 일시정지 동안 멈춤 대기 (스토리 전환 시 즉시 탈출)
        const waitWhilePaused = async () => {
            while (checkState().paused) {
                await waitControlTick(150);
            }
        };

        // 관람 호흡 대기 — 배속 반영, selfcheck 시 짧게 줄임
        const beat = async (ms = 900) => {
            await waitWhilePaused();
            const rawMs = selfcheck ? Math.min(Math.max(0, ms), 80) : Math.max(0, ms);
            if (rawMs === 0) return;

            let elapsed = 0;
            while (elapsed < rawMs) {
                await waitWhilePaused();
                const spd = server.getDirectorState().speed || 1;
                const targetTotal = selfcheck ? rawMs : Math.round(rawMs / spd);
                const remain = targetTotal - elapsed;
                if (remain <= 0) break;
                const chunk = Math.min(remain, 120);
                const t0 = Date.now();
                await waitControlTick(chunk);
                elapsed += Date.now() - t0;
            }
            await waitWhilePaused();
        };

        // 칸 정보 읽기 (about:blank 등으로 주소가 바뀌어도 캐시된 프레임 유지)
        const slot = (n) => {
            const entry = slotEntries.get(n);
            if (!entry) throw new Error(`없는 칸 번호: ${n}`);
            const live = shellPage.frames().find((f) => f.url().startsWith(entry.url));
            if (live && !live.isDetached()) entry.frame = live;
            return {
                slot: entry.slot,
                account: entry.account,
                frame: entry.frame,
                url: entry.url,
                role: entry.role,
            };
        };

        // 프레임이 떨어졌을 때만 DOM에서 다시 붙이기
        const ensureFrame = async (n) => {
            const entry = slotEntries.get(n);
            if (!entry) throw new Error(`없는 칸 번호: ${n}`);
            const cur = slot(n).frame;
            if (cur && !cur.isDetached()) return cur;
            const handle = await shellPage.locator(`.cell[data-slot="${n}"] iframe`).elementHandle({ timeout: 10_000 });
            const frame = await handle?.contentFrame();
            if (!frame) throw new Error(`${n}번 iframe 못 찾음`);
            entry.frame = frame;
            return frame;
        };

        // 칸 번호 배열 만들기 (기본 1..playerCount)
        const slots = (from = 1, to = story.playerCount) => {
            const out = [];
            for (let i = from; i <= to; i += 1) out.push(i);
            return out;
        };

        // 특정 참가자 하단 띠 정보 부분 갱신
        const setPlayerStatus = (slotNo, patch) => {
            const cur = playerBars.get(slotNo);
            if (!cur || !patch || typeof patch !== 'object') return;
            if (typeof patch.nickname === 'string') cur.nickname = patch.nickname;
            if (typeof patch.role === 'string') cur.role = ROLE_LABELS[patch.role] || patch.role;
            if (typeof patch.status === 'string') cur.status = patch.status;
            pushPlayers();
        };

        // 서버 판 요약으로 하단 띠 직업·생존 상태 한꺼번에 맞춤
        const syncPlayersFromGame = (gameSummary) => {
            if (!gameSummary || !Array.isArray(gameSummary.players)) return;
            for (let n = 1; n <= totalSlots; n += 1) {
                const entry = slotEntries.get(n);
                if (entry.reassigned) continue;
                const found = gameSummary.players.find((p) => p.uuid === entry.account.uuid);
                if (!found) continue;
                entry.role = found.role;
                const status = found.isParticipating === false
                    ? 'out'
                    : (found.alive === false ? 'dead' : 'alive');
                playerBars.set(n, {
                    slot: n,
                    nickname: found.nickname || entry.account.nickname,
                    role: ROLE_LABELS[found.role] || found.role,
                    status,
                });
            }
            pushPlayers();
        };

        // 상단 장면 배너·자막·기대 기준 갱신 뒤 한 박자 쉬기
        const scene = async (no, overrides = {}) => {
            const def = story.scenes.find((s) => Number(s.no) === Number(no));
            if (!def) throw new Error(`스토리 ${story.id}에 ${no}번 장면 없음`);
            currentSceneNo = Number(no);
            const actingSlot = overrides.actingSlot ?? overrides.actor ?? def.actor ?? 1;
            const subtitle = overrides.subtitle ?? def.subtitle ?? '';
            const expectText = overrides.expectText ?? overrides.expect ?? def.expect ?? '';
            server.patchDirectorState({
                sceneNo: currentSceneNo,
                totalScenes: story.scenes.length,
                subtitle,
                expectText,
                actingSlot,
                ...(overrides.cameraSlot !== undefined ? { cameraSlot: overrides.cameraSlot } : {}),
            });
            log(`[${story.id}편 장면 ${currentSceneNo}/${story.scenes.length}] ${subtitle}`);
            await beat(selfcheck ? 80 : 1100);
        };

        // 보는 칸 옮기기
        const focus = async (slotNo, subtitleOverride) => {
            const patch = { actingSlot: slotNo };
            if (subtitleOverride !== undefined) patch.subtitle = subtitleOverride;
            server.patchDirectorState(patch);
            await beat(selfcheck ? 40 : 450);
        };

        // 실패 시 스크린샷 남기고 selfcheck면 던짐, 관람 중이면 빨간 배너로 멈춰 사용자 확인 기다림
        const handleCheckFailure = async (errorMsg, { slot: failSlot } = {}) => {
            const shotName = `${story.id}-scene${currentSceneNo || 0}-${Date.now()}.png`;
            const shotPath = path.join(SHOTS_DIR, shotName);
            await shellPage.screenshot({ path: shotPath, timeout: 10_000 }).catch(() => {});
            log(`검증 실패 [${story.id}편 장면 ${currentSceneNo}]: ${errorMsg} (사진 ${shotName})`);

            if (selfcheck) {
                const err = new Error(errorMsg);
                err.isCheckError = true;
                err.screenshot = shotPath;
                throw err;
            }

            server.patchDirectorState({
                paused: true,
                pauseReason: 'error',
                errorText: errorMsg,
                ...(failSlot ? { actingSlot: failSlot } : {}),
            });
            await waitWhilePaused();
        };

        // 조건 확인 — 함수면 timeoutMs 동안 250ms 간격으로 재시도
        const check = async (fnOrBool, errorMsg, { slot: targetSlot, timeoutMs = 12000 } = {}) => {
            await beat(0);
            if (typeof fnOrBool !== 'function') {
                if (fnOrBool) return true;
                await handleCheckFailure(errorMsg, { slot: targetSlot });
                return false;
            }

            const voidFn = isVoidAssertionFn(fnOrBool);
            const deadline = Date.now() + timeoutMs;
            let lastErr = null;
            while (Date.now() <= deadline) {
                checkState();
                try {
                    const res = await fnOrBool();
                    if (res || (res === undefined && voidFn)) return res ?? true;
                    lastErr = null;
                } catch (err) {
                    if (err?.code === 'STORY_SWITCH') throw err;
                    lastErr = err;
                }
                if (Date.now() >= deadline) break;
                await sleep(250);
            }

            const detail = lastErr ? `${errorMsg} (${firstLine(lastErr)})` : errorMsg;
            await handleCheckFailure(detail, { slot: targetSlot });
            return false;
        };

        const ctx = {
            story,
            selfcheck,
            server,
            shellPage,
            context,
            e2e,
            internal,
            db,
            accounts: trackedAccounts,
            slot,
            slots,
            ensureFrame,
            slotEntries,
            scene,
            focus,
            beat,
            check,
            syncPlayersFromGame,
            setPlayerStatus,
            waitNextDialog: (o) => dialogs.waitNext(o),
            consumeRecentAlert: (sinceAt) => dialogs.consumeRecentAlert(sinceAt),
            log,
        };
        ctx.act = createActions(ctx);

        const epFile = episodeFileFor(story);
        const mod = require(epFile);
        const runEpisode = typeof mod === 'function' ? mod : (mod?.run ?? mod?.default);
        if (typeof runEpisode !== 'function') {
            throw new Error(`에피소드 모듈이 함수를 내보내지 않음: ${epFile}`);
        }

        try {
            await runEpisode(ctx);
        } finally {
            // 다음 편이 이전 소켓·예약과 안 엉키게 칸을 비우고 네트워크 차단·계정 예약·DB 계정 정리
            for (let n = 1; n <= totalSlots; n += 1) {
                server.restoreSlotNetwork?.(n);
            }
            const uuids = [...storyCreatedUuids];
            await e2e.clearRoles(uuids).catch(() => {});
            for (const entry of slotEntries.values()) {
                await entry.frame?.goto('about:blank').catch(() => {});
            }
            await context.clearCookies().catch(() => {});
            if (uuids.length > 0) {
                const deleted = await rawAccounts.deleteAccounts(uuids).catch(() => 0);
                if (deleted > 0) uuids.forEach((u) => allCreatedUuids.delete(u));
            }
        }
    }

    // 스토리 목록에서 편 번호 찾기 (없으면 null)
    const findStory = (id) => {
        const norm = /^\d+$/.test(String(id)) ? String(id).padStart(2, '0') : String(id);
        return stories.find((s) => s.id === norm || s.id === String(id)) ?? null;
    };

    // 지정한 편 또는 전체(1~6편) 실행, 관람 중 드롭다운 전환도 반영
    async function run({ storyArg = 'all' } = {}) {
        const metaList = stories.map((s) => ({ id: s.id, title: s.title, playerCount: s.playerCount }));
        server.patchDirectorState({
            stories: metaList,
            speed,
            autoFollow: true,
        });

        const isAll = String(storyArg).toLowerCase() === 'all';
        let idx = 0;
        if (!isAll) {
            const first = findStory(storyArg);
            if (!first) throw new Error(`없는 스토리 번호: ${storyArg}`);
            idx = stories.indexOf(first);
        }

        const results = [];
        let singleDone = false;

        while (!closed) {
            if (singleDone) {
                if (selfcheck) break;
                // 단일 편 관람이 끝나면 사용자가 다른 편을 고르거나 닫을 때까지 대기
                server.patchDirectorState({
                    subtitle: `${stories[idx]?.title ?? '스토리'} 관람 완료 — 아래 스토리 목록에서 다른 편을 고를 수 있음`,
                    expectText: '',
                    paused: false,
                    pauseReason: null,
                    errorText: null,
                });
                await waitControlTick(300);
                const reqId = server.getDirectorState().requestedStoryId;
                if (reqId) {
                    const target = findStory(reqId);
                    server.patchDirectorState({ requestedStoryId: null });
                    if (target) {
                        idx = stories.indexOf(target);
                        singleDone = false;
                        continue;
                    }
                }
                continue;
            }

            if (idx >= stories.length) {
                if (selfcheck) break;
                server.patchDirectorState({
                    subtitle: '전체 스토리 관람 완료! 아래 스토리 목록에서 다시 볼 편을 고를 수 있음',
                    expectText: '',
                    paused: false,
                    pauseReason: null,
                    errorText: null,
                });
                await waitControlTick(300);
                const reqId = server.getDirectorState().requestedStoryId;
                if (reqId) {
                    const target = findStory(reqId);
                    server.patchDirectorState({ requestedStoryId: null });
                    if (target) idx = stories.indexOf(target);
                }
                continue;
            }

            const story = stories[idx];
            const t0 = Date.now();
            try {
                log(`▶ ${story.title} 시작`);
                await runStory(story);
                results.push({ id: story.id, title: story.title, ok: true, ms: Date.now() - t0 });
                log(`✔ ${story.title} 완료 (${((Date.now() - t0) / 1000).toFixed(1)}초)`);
                if (!isAll) singleDone = true;
                else idx += 1;
            } catch (err) {
                if (err instanceof StorySwitchError || err?.code === 'STORY_SWITCH') {
                    log(`↻ 스토리 전환 요청: ${err.storyId}`);
                    const target = findStory(err.storyId);
                    server.patchDirectorState({ requestedStoryId: null });
                    if (target) idx = stories.indexOf(target);
                    else idx += 1;
                    singleDone = false;
                    continue;
                }
                results.push({ id: story.id, title: story.title, ok: false, error: firstLine(err), ms: Date.now() - t0 });
                log(`✘ ${story.title} 실패: ${firstLine(err)}`);
                if (selfcheck) {
                    if (!isAll) break;
                    idx += 1;
                    continue;
                }
                if (closed) break;
                server.patchDirectorState({
                    paused: true,
                    pauseReason: 'error',
                    errorText: `${story.id}편 오류: ${firstLine(err)}`,
                });
                while (!closed) {
                    const st = server.getDirectorState();
                    if (st.requestedStoryId) break;
                    if (!st.paused) break;
                    await waitControlTick(200);
                }
                const st = server.getDirectorState();
                if (st.requestedStoryId) {
                    const target = findStory(st.requestedStoryId);
                    server.patchDirectorState({ requestedStoryId: null });
                    if (target) idx = stories.indexOf(target);
                    continue;
                }
                if (!isAll) singleDone = true;
                else idx += 1;
            }
        }

        return results;
    }

    // 남은 임시 계정·리스너 정리 (start.js 종료 시 한 번)
    async function cleanup() {
        closed = true;
        wakeControlWaiters();
        offControl();
        dialogs.detach();
        const remaining = [...allCreatedUuids];
        if (remaining.length > 0) {
            await rawAccounts.deleteAccounts(remaining).catch(() => {});
            allCreatedUuids.clear();
        }
    }

    return { run, runStory, cleanup };
}

module.exports = { createDirector, StorySwitchError, ROLE_LABELS, SHOTS_DIR };
