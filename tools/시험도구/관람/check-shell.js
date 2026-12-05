'use strict';

// 관람 겉 화면·프록시·파서 자체 확인 파일 (가짜 HTTP 서버 + 임시 PC 더미 HTML로 진짜 백엔드·DB 없이 검증)
// 실행 전 CPU·여유 메모리 확인 뒤 크롬으로 1~6번 항목을 검사하고 임시 서버·브라우저를 반드시 닫음
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { createRequire } = require('node:module');
const { startServer } = require('./server');
const { parseStoryMarkdown, loadStories } = require('./parser');

const HERE = __dirname;
const REPO = path.join(HERE, '..', '..', '..');
const PORT = 5396;
const FAKE_API_PORT = 5397;

const results = [];
const check = (name, ok, detail = '') => {
    results.push({ name, ok: Boolean(ok), detail });
    console.log(`${ok ? '통과' : '실패'}  ${name}${detail ? `  — ${detail}` : ''}`);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// 돌리기 전 시스템 여유 확인 (CPU <= 85%, 여유 RAM >= 4GB) — Node os.cpus() 두 번 재어 평균 사용률 계산
async function checkResources() {
    const freeGb = os.freemem() / (1024 ** 3);
    const snap = () => os.cpus().reduce((acc, c) => {
        const t = c.times;
        const total = t.user + t.nice + t.sys + t.idle + t.irq;
        return { idle: acc.idle + t.idle, total: acc.total + total };
    }, { idle: 0, total: 0 });
    const a = snap();
    await sleep(250);
    const b = snap();
    const dTotal = Math.max(1, b.total - a.total);
    const cpuPct = Math.round(((dTotal - (b.idle - a.idle)) / dTotal) * 100);
    console.log(`시스템 상태: CPU ${cpuPct}%, 여유 RAM ${freeGb.toFixed(2)} GB`);
    if (cpuPct > 85) {
        throw new Error(`CPU 사용률이 높음 (${cpuPct}% > 85%)`);
    }
    if (freeGb < 4) {
        throw new Error(`여유 RAM 부족 (${freeGb.toFixed(2)} GB < 4 GB)`);
    }
}

// 가짜 백엔드 HTTP 서버 — /health 응답과 칸별 쿠키·Origin 확인만 제공
function startFakeApi() {
    const server = http.createServer((req, res) => {
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        if (req.url.startsWith('/health')) { res.end(JSON.stringify({ ok: true })); return; }
        res.end(JSON.stringify({ url: req.url, origin: req.headers.origin ?? null, cookie: req.headers.cookie ?? null }));
    });
    return new Promise((resolve) => server.listen(FAKE_API_PORT, '127.0.0.1', () => {
        resolve({ close: () => new Promise((done) => server.close(() => done())) });
    }));
}

// 임시 PC 더미 빌드 만들기 — 각 칸에서 버튼 클릭·입력·포인터 표시가 실제처럼 돌게 함
function createDummyBuild(dir) {
    fs.mkdirSync(dir, { recursive: true });
    const html = `<!doctype html>
<html lang="ko">
<head><meta charset="utf-8"><title>더미 PC 게임</title></head>
<body>
  <div id="root">
    <h3 id="slotTitle">로딩 중</h3>
    <button id="readyBtn" type="button">준비완료</button>
    <span id="clickCount">0</span>
  </div>
  <script>
    const m = /^p(\\d+)\\./.exec(location.hostname);
    document.getElementById('slotTitle').textContent = (m ? m[1] : '?') + '번 참가자 화면';
    let count = 0;
    document.getElementById('readyBtn').addEventListener('click', () => {
      count += 1;
      document.getElementById('clickCount').textContent = String(count);
    });
  </script>
</body>
</html>`;
    fs.writeFileSync(path.join(dir, 'index.html'), html, 'utf8');
}

async function main() {
    await checkResources();

    // 1. parseStoryMarkdown 및 loadStories 정상 파싱 확인
    const sampleMd = `# 테스트 스토리\n\n\`\`\`json theater-story\n${JSON.stringify({
        id: '01',
        title: '1편 · 5인 정석 시민 승',
        playerCount: 5,
        roles: { 1: 'CITIZEN', 2: 'JOKER', 3: 'CITIZEN', 4: 'CITIZEN', 5: 'CITIZEN' },
        scenes: [{ no: 1, actor: 1, subtitle: '방 생성', expect: '정원 5명이 모두 모여야 시작' }],
    }, null, 2)}\n\`\`\`\n`;
    const parsed = parseStoryMarkdown(sampleMd, 'sample.md');
    check(
        '1) parseStoryMarkdown 정상 파싱 및 필수 필드 확인',
        parsed.id === '01' && parsed.playerCount === 5 && parsed.scenes.length === 1,
        `${parsed.id} / ${parsed.title}`,
    );

    const storiesDir = path.join(REPO, 'docs', '관람_스토리');
    if (fs.existsSync(storiesDir)) {
        const loaded = loadStories(storiesDir);
        check('1-보조) docs/관람_스토리 마크다운 전체 파싱', loaded.length === 6, `${loaded.length}편`);
    }

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'joker-theater-check-'));
    const dummyBuild = path.join(tmpDir, 'desktop');
    createDummyBuild(dummyBuild);

    const fakeApi = await startFakeApi();
    const controlEvents = [];
    const tool = await startServer({
        port: PORT,
        apiUrl: `http://127.0.0.1:${FAKE_API_PORT}`,
        desktopBuild: dummyBuild,
        count: 5,
        directorState: {
            storyId: '01',
            storyTitle: '1편 · 5인 정석 시민 승',
            stories: [
                { id: '01', title: '1편 · 5인 정석 시민 승', playerCount: 5 },
                { id: '02', title: '2편 · 6인 의사 구출', playerCount: 6 },
            ],
            sceneNo: 1,
            totalScenes: 10,
            subtitle: '대기방에서 준비 중',
            expectText: '준비완료',
            actingSlot: 1,
            cameraSlot: 1,
            autoFollow: true,
            players: [
                { slot: 1, nickname: '방장유저', role: '귀족', status: 'alive' },
                { slot: 2, nickname: '광대유저', role: '광대', status: 'alive' },
                { slot: 3, nickname: '의사유저', role: '의사', status: 'alive' },
                { slot: 4, nickname: '경비유저', role: '경비원', status: 'alive' },
                { slot: 5, nickname: '사냥꾼', role: '마녀사냥꾼', status: 'alive' },
            ],
        },
    });
    tool.onControl((ev) => controlEvents.push(ev));

    const { chromium } = createRequire(path.join(REPO, 'e2e', 'package.json'))('@playwright/test');
    const browser = await chromium.launch({ args: ['--mute-audio'] });
    const context = await browser.newContext({ viewport: { width: 1440, height: 860 }, locale: 'ko-KR' });
    const page = await context.newPage();

    const frameOf = (n) => page.frames().find((f) => f.url().startsWith(`http://p${n}.multi.localhost:${PORT}`));
    const waitFrameReady = async (n) => {
        for (let i = 0; i < 60 && !frameOf(n); i += 1) await sleep(100);
        const f = frameOf(n);
        if (!f) throw new Error(`${n}번 iframe 못 찾음`);
        await f.waitForFunction(() => Boolean(document.getElementById('readyBtn')), null, { timeout: 10_000 });
        return f;
    };
    const shownSlots = () => page.evaluate(() => [...document.querySelectorAll('.cell.shown')].map((c) => Number(c.dataset.slot)));

    try {
        await page.goto(tool.shellUrl);
        for (let n = 1; n <= 5; n += 1) await waitFrameReady(n);
        check('기본) 5개 칸 iframe 로드 및 초기 1번 칸만 .shown', JSON.stringify(await shownSlots()) === '[1]', JSON.stringify(await shownSlots()));

        // 2. actingSlot 변경 시 autoFollow=true면 해당 슬롯이 .shown이 되는지
        tool.patchDirectorState({ actingSlot: 3, sceneNo: 6, subtitle: '투표취소 후 4번에게 재투표', expectText: '바뀐 표로 집계' });
        await page.waitForFunction(() => {
            const shown = [...document.querySelectorAll('.cell.shown')].map((c) => Number(c.dataset.slot));
            return shown.length === 1 && shown[0] === 3;
        }, null, { timeout: 3000 });
        check('2) actingSlot=3 변경 시 autoFollow=true면 3번 칸이 .shown 됨', JSON.stringify(await shownSlots()) === '[3]', JSON.stringify(await shownSlots()));

        // 3. 사용자가 1번 칸으로 수동 전환해 3번 칸이 .inactive(opacity:0)가 되었을 때 가시성·활성 상태 및 백그라운드 DOM 클릭 확인
        await page.click('#slots .slot[data-slot="1"]');
        await page.waitForFunction(() => {
            const c3 = document.querySelector('.cell[data-slot="3"]');
            const s1 = document.querySelector('.cell[data-slot="1"]');
            return s1?.classList.contains('shown')
                && c3?.classList.contains('inactive')
                && document.documentElement.dataset.shownSlot === '1';
        }, null, { timeout: 3000 });
        const f1 = frameOf(1);
        const f3 = frameOf(3);
        const c3Style = await page.evaluate(() => {
            const cs = getComputedStyle(document.querySelector('.cell[data-slot="3"]'));
            return {
                opacity: cs.opacity,
                visibility: cs.visibility,
                display: cs.display,
                pointerEvents: cs.pointerEvents,
                shownSlotAttr: document.documentElement.dataset.shownSlot,
                theater: window.__THEATER,
            };
        });
        const readyBtn3 = f3.getByRole('button', { name: '준비완료' });
        await readyBtn3.waitFor({ state: 'visible', timeout: 1500 });
        const btnVisibleInInactive = await readyBtn3.isVisible();
        const btnEnabledInInactive = await readyBtn3.isEnabled();
        await readyBtn3.evaluate((el) => el.click());
        const clickedCount3 = await f3.textContent('#clickCount');
        const clickedCount1 = await f1.textContent('#clickCount');
        const stillShown1 = JSON.stringify(await shownSlots()) === '[1]';
        check(
            '3) 안 보는 슬롯(.inactive) 버튼 visible·enabled 및 백그라운드 evaluate 클릭 즉시 성공(1번 화면 유지)',
            c3Style.opacity === '0'
                && c3Style.visibility !== 'hidden'
                && c3Style.display !== 'none'
                && c3Style.shownSlotAttr === '1'
                && c3Style.theater?.shownSlot === 1
                && c3Style.theater?.gridMode === false
                && btnVisibleInInactive
                && btnEnabledInInactive
                && clickedCount3 === '1'
                && clickedCount1 === '0'
                && stillShown1,
            `opacity:${c3Style.opacity}, isVisible:${btnVisibleInInactive}, enabled:${btnEnabledInInactive}, f3Count:${clickedCount3}, f1Count:${clickedCount1}, shownSlot:${c3Style.shownSlotAttr}`,
        );

        // 4. 하단 슬롯 단추 수동 클릭 시 autoFollow 꺼짐 유지 + 다시 [🎥 자동 따라가기] 클릭 시 actingSlot 복귀
        const followAfterManual = tool.getDirectorState().autoFollow;
        tool.patchDirectorState({ actingSlot: 4 });
        await sleep(300);
        const stayedOnOne = JSON.stringify(await shownSlots()) === '[1]';
        await page.click('#followBtn');
        await page.waitForFunction(() => {
            const shown = [...document.querySelectorAll('.cell.shown')].map((c) => Number(c.dataset.slot));
            return shown.length === 1 && shown[0] === 4;
        }, null, { timeout: 3000 });
        const followAfterReenable = tool.getDirectorState().autoFollow;
        const f4 = frameOf(4);
        await f4.getByRole('button', { name: '준비완료' }).click({ timeout: 2000 });
        const f4Clicked = await f4.textContent('#clickCount');
        const theater4 = await page.evaluate(() => ({
            attr: document.documentElement.dataset.shownSlot,
            theater: window.__THEATER,
        }));
        check(
            '4) 수동 클릭 시 autoFollow=false 유지 & 다시 자동 따라가기 클릭 시 actingSlot(4번) 복귀 및 포인터 클릭 성공',
            followAfterManual === false
                && stayedOnOne
                && followAfterReenable === true
                && JSON.stringify(await shownSlots()) === '[4]'
                && theater4.attr === '4'
                && theater4.theater?.shownSlot === 4
                && f4Clicked === '1',
            `manual=${followAfterManual}, stayed1=${stayedOnOne}, reenabled=${followAfterReenable}, shown=${JSON.stringify(await shownSlots())}, f4Clicked=${f4Clicked}`,
        );

        // 5. errorText + paused:true 패치 시 빨간 경고 바 + [▶ 확인 후 계속 진행] 단추 노출 및 클릭 해제
        tool.patchDirectorState({ paused: true, errorText: '투표 단추가 보이지 않음' });
        await page.waitForSelector('#topBar.error', { timeout: 3000 });
        const errBarBg = await page.evaluate(() => getComputedStyle(document.getElementById('topBar')).backgroundColor);
        const resumeBtnVisible = await page.locator('#resumeErrorBtn').isVisible();
        await page.click('#resumeErrorBtn');
        await page.waitForFunction(() => !document.getElementById('topBar').classList.contains('error'), null, { timeout: 3000 });
        const afterResume = tool.getDirectorState();
        check(
            '5) errorText+paused 패치 시 빨간 경고 바·복구 단추 뜨고 클릭하면 해제됨',
            resumeBtnVisible && afterResume.paused === false && afterResume.errorText === null,
            `bg=${errBarBg}, paused=${afterResume.paused}, errorText=${afterResume.errorText}`,
        );

        // 6. window.__theaterShowClick 호출 시 포인터 표시 요소가 생겼다 사라지는지
        await f4.evaluate(() => window.__theaterShowClick(180, 140, '준비완료 클릭', 350));
        const appeared = await f4.evaluate(() => {
            const el = document.querySelector('[data-theater-click="1"]');
            if (!el) return null;
            const cs = getComputedStyle(el);
            return {
                text: el.textContent,
                position: cs.position,
                pointerEvents: cs.pointerEvents,
                zIndex: cs.zIndex,
            };
        });
        await sleep(450);
        const gone = await f4.evaluate(() => document.querySelectorAll('[data-theater-click="1"]').length === 0);
        check(
            '6) window.__theaterShowClick 호출 시 포인터 표시 생겼다 durationMs 뒤 사라짐',
            Boolean(appeared && appeared.text.includes('준비완료 클릭') && appeared.position === 'fixed' && appeared.pointerEvents === 'none' && appeared.zIndex === '2147483647' && gone),
            `appeared=${JSON.stringify(appeared)}, gone=${gone}`,
        );
    } finally {
        await browser.close().catch(() => {});
        await tool.close().catch(() => {});
        await fakeApi.close().catch(() => {});
        fs.rmSync(tmpDir, { recursive: true, force: true });
    }

    const failed = results.filter((r) => !r.ok);
    console.log(`\n요약: ${results.length - failed.length}/${results.length} 통과`);
    process.exit(failed.length ? 1 : 0);
}

main().catch((error) => {
    console.error(`[check-shell] 오류: ${error?.stack ?? error}`);
    process.exit(1);
});
