'use strict';

// 밤 시험 화면 글자·기록 파일, 역할·차례 글자 표·조사 붙이기 + 밤 차례 안내·낮 시작 연출(암살 영상·글 창) 화면 기록·결과 화면 읽기
// _night/index.js가 다시 내보냄 (b-night 시험은 require('./_night')로 씀)
const { expect } = require('@playwright/test');
const { ROLE_LABELS } = require('../../../../helpers/ui');

const ACTION_LABELS = Object.freeze({ JOKER: '암살', DOCTOR: '보호', GUARD: '조사', WITCH_HUNTER: '확인' });
const TIMEBAR_ACTION_LABELS = Object.freeze({ JOKER: '암살', DOCTOR: '치료', GUARD: '조사', WITCH_HUNTER: '확인' });
const TURN_MESSAGES = Object.freeze({
    JOKER: '광대의 시간입니다',
    DOCTOR: '의사의 시간입니다',
    GUARD: '경비원의 시간입니다',
    WITCH_HUNTER: '마녀사냥꾼의 시간입니다',
});
// 시간 바 상태 글 (PC 빌드본은 시간 바를 펼쳤을 때만 보임, 표가 다 차 마감이 당겨진 5초 동안은 '[5초 뒤 마감]'으로 바뀜)
const TURN_TAGS = Object.freeze(
    Object.fromEntries(Object.entries(TIMEBAR_ACTION_LABELS).map(([role, action]) => [role, `[밤 - ${action}]`])),
);
// 역할 이름 화면 글자는 helpers/ui.js 것 그대로 (옛 이름 ROLE_NAMES)
const ROLE_NAMES = ROLE_LABELS;

/** 받침 따라 조사 붙이기: josa('경비원', '이', '가') → '경비원이' */
function josa(word, withFinal, withoutFinal) {
    const code = word.charCodeAt(word.length - 1) - 0xac00;
    const hasFinal = code >= 0 && code <= 11171 && code % 28 !== 0;
    return word + (hasFinal ? withFinal : withoutFinal);
}

/**
 * 화면 기록 걸기: 밤 역할 안내 창이 뜰 때마다 역할을, 내게만 오는 밤 결과 창·낮 시작 연출 글 창·암살 영상 아래 글이 뜰 때마다 종류·글을 적음, autoConfirm이면 '단계 전환 안내'는 바로 확인 누름
 * 밤에는 영상이 없음 (암살 영상은 낮이 될 때 모두에게) → kills·videos는 낮 시작 연출의 암살 영상 창이 뜬 수·튼 영상 파일
 * autoConfirmDawn이면 낮 시작 연출 글 창(아무 일도 일어나지 않았음 등)도 바로 확인 (그 창 글·보임을 볼 시험은 끄고 직접 확인)
 * (판 화면에 들어온 뒤 부름, SPA라 결과 화면까지 기록이 남음)
 */
async function recordUi(page, { autoConfirm = true, autoConfirmDawn = false } = {}) {
    await page.evaluate(({ auto, autoDawn }) => {
        if (window.__nightRec) return;
        const rec = { turns: [], privateResults: [], dawnReports: [], dawnMessages: [], kills: 0, entrances: [], videos: [] };
        window.__nightRec = rec;
        let lastTurnEl = null;
        let lastPrivate = null;
        let lastDawn = null;
        let lastDawnMsg = null;
        let lastKill = null;
        let lastEntrance = null;
        const scan = () => {
            const turnEl = document.querySelector('[data-night-turn-role]');
            if (turnEl && turnEl !== lastTurnEl) rec.turns.push(turnEl.getAttribute('data-night-turn-role'));
            lastTurnEl = turnEl;
            const priv = document.querySelector('[data-ingame-night-private-result]');
            if (priv && priv !== lastPrivate) rec.privateResults.push(priv.innerText.replace(/\s+/g, ' ').trim());
            lastPrivate = priv;
            // 낮 시작 연출 글 창 종류 (QUIET·KILLED, 영상이 오류로 끝나 글 창으로 바뀐 때도 적힘)
            const dawn = document.querySelector('[data-ingame-dawn-report]');
            if (dawn && dawn !== lastDawn) rec.dawnReports.push(dawn.getAttribute('data-ingame-dawn-report'));
            lastDawn = dawn;
            // 아무도 안 죽은 밤 글 창은 '확인'을 눌러야 닫히고 그동안 '낮이 되었습니다'가 뒤에 밀림 → 원하면 같이 누름
            if (autoDawn && dawn) {
                const btn = [...dawn.querySelectorAll('button')].find((b) => b.innerText.trim() === '확인');
                if (btn) setTimeout(() => btn.click(), 50);
            }
            // 암살 영상 아래 글 ('지난밤 ○○님이 살해당했습니다')
            const dawnMsg = document.querySelector('[data-ingame-dawn-report-message]');
            if (dawnMsg && dawnMsg !== lastDawnMsg) rec.dawnMessages.push(dawnMsg.innerText.replace(/\s+/g, ' ').trim());
            lastDawnMsg = dawnMsg;
            // 암살 영상 창 (표시 이름은 옛 밤 성공 영상 것 그대로, 지금은 낮 시작 연출에서만 뜸)
            const kill = document.querySelector('[data-ingame-night-success-kill]');
            if (kill && kill !== lastKill) rec.kills += 1;
            lastKill = kill;
            // 암살 영상 파일 이름 (주소가 바뀔 때마다 적음, 영상이 오류로 끝나 글 창으로 바뀌면 안 적힘)
            const video = document.querySelector('[data-ingame-night-success-source-video]');
            const src = video ? (video.getAttribute('src') || '').split('/').pop() : null;
            if (src && src !== rec.videos[rec.videos.length - 1]) rec.videos.push(src);
            const ent = document.querySelector('[data-ingame-phase-entrance]');
            if (ent && ent !== lastEntrance) rec.entrances.push(ent.getAttribute('data-ingame-phase-entrance'));
            lastEntrance = ent;
            if (auto && ent) {
                const btn = [...ent.querySelectorAll('button')].find((b) => b.innerText.trim() === '확인');
                if (btn) setTimeout(() => btn.click(), 50);
            }
        };
        new MutationObserver(scan).observe(document.body, { childList: true, subtree: true, attributes: true });
        scan();
    }, { auto: autoConfirm, autoDawn: autoConfirmDawn });
}

/** 화면 기록 읽기 */
function readUi(page) {
    return page.evaluate(() => window.__nightRec ?? null);
}

/** 결과 화면까지: /gameresult → 연출 영상 건너뛰기(뜨면) → 승패 띠 */
async function reachResult(page, { timeout = 60000 } = {}) {
    await expect(page).toHaveURL(/\/gameresult/, { timeout });
    const skip = page.getByRole('button', { name: '건너뛰기' });
    const banner = page.getByText(/^(승리|패배)$/);
    await expect(async () => {
        if (await skip.isVisible().catch(() => false)) await skip.click({ timeout: 1000 }).catch(() => {});
        await expect(banner).toBeVisible({ timeout: 1000 });
    }).toPass({ timeout: 45000 });
}

module.exports = { ACTION_LABELS, TIMEBAR_ACTION_LABELS, TURN_MESSAGES, TURN_TAGS, ROLE_NAMES, josa, recordUi, readUi, reachResult };
