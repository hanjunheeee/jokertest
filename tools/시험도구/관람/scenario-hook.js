'use strict';

// 시나리오 관람 갈고리 파일 — 시나리오 시험(e2e/tests/scenario)이 도는 동안 사람마다의 화면을 관람 벽(scenario.js)으로 보냄
// e2e/tests/scenario/_kit.js가 SCENARIO_WATCH_HOOK 환경값이 있을 때만 부름 — 시험 동작·기대값은 안 바꾸고 보기만 함, 여기서 난 오류는 전부 삼킴
const BASE = String(process.env.SCENARIO_WATCH_URL || '').replace(/\/$/, '');
const PAUSE_MS = Math.max(0, Number(process.env.SCENARIO_WATCH_PAUSE ?? 1200) || 0);
const FRAME_GAP_MS = 200;
const IDLE_SHOT_MS = 1500;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const pageSlot = new WeakMap();
const contextSlot = new WeakMap();

// 관람 벽으로 보내기 — 벽이 꺼져 있어도 시험은 그대로 돎
function post(pathname, body, type) {
    if (!BASE) return Promise.resolve();
    return fetch(`${BASE}${pathname}`, { method: 'POST', headers: { 'content-type': type }, body }).then(() => {}, () => {});
}
const send = (event) => post('/event', JSON.stringify(event), 'application/json');

// 창 하나의 화면을 계속 찍어 보냄 — 바뀔 때마다(screencast), 안 바뀌면 1.5초마다 한 장
async function attachPage(page, slot) {
    if (pageSlot.has(page)) return;
    pageSlot.set(page, slot);
    try {
        const cdp = await page.context().newCDPSession(page);
        let lastAt = 0;
        let busy = false;
        const push = (data) => {
            if (busy) return;
            busy = true;
            lastAt = Date.now();
            post(`/frame/${slot}`, data, 'text/plain').then(() => { busy = false; });
        };
        cdp.on('Page.screencastFrame', ({ data, sessionId }) => {
            cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
            if (Date.now() - lastAt >= FRAME_GAP_MS) push(data);
        });
        await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 60, maxWidth: 960, maxHeight: 900, everyNthFrame: 1 });
        const timer = setInterval(() => {
            if (Date.now() - lastAt < IDLE_SHOT_MS) return;
            cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 55 }).then(({ data }) => push(data), () => {});
        }, IDLE_SHOT_MS);
        timer.unref?.();
        page.once('close', () => clearInterval(timer));
    } catch { /* 화면 보내기 실패는 시험과 무관 */ }
}

// 시나리오 하나 시작 — 벽의 칸을 비우고 제목을 바꿈
function begin({ plat, id, title } = {}) {
    try { send({ type: 'begin', plat, id, title: title ?? '' }); } catch { /* 무시 */ }
}

// 사람 한 명 등장 — 그 사람 브라우저의 지금 창과 앞으로 열릴 창(다시 들어오기)을 모두 그 칸에 붙임
async function join(person, index, plat) {
    try {
        const slot = index + 1;
        contextSlot.set(person.context, slot);
        await send({ type: 'join', slot, plat, nickname: person.account?.nickname ?? `${slot}번` });
        for (const page of person.context.pages()) await attachPage(page, slot);
        person.context.on('page', (page) => { attachPage(page, slot); });
    } catch { /* 무시 */ }
}

// 직업이 정해짐 — 칸마다 직업 표시
function roles(players, roleMap) {
    try {
        const bySlot = {};
        for (const p of players ?? []) {
            const slot = contextSlot.get(p.context);
            const role = roleMap?.[p.account?.uuid];
            if (slot && role) bySlot[slot] = role;
        }
        send({ type: 'roles', bySlot });
    } catch { /* 무시 */ }
}

// 사진을 찍는 순간 = 봐야 하는 순간 — 그 칸을 크게 보여 주고 자막을 띄운 뒤 잠깐 멈춤
async function caption(page, label) {
    try {
        const slot = pageSlot.get(page) ?? contextSlot.get(page.context()) ?? null;
        await send({ type: 'caption', slot, label: String(label ?? '') });
        if (PAUSE_MS > 0) await sleep(PAUSE_MS);
    } catch { /* 무시 */ }
}

module.exports = { begin, join, roles, caption };
