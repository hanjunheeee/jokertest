#!/usr/bin/env node
'use strict';

// 시나리오 관람 벽 진입점 파일 — 시나리오 시험 24개(e2e/tests/scenario, PC·모바일)를 그대로 돌리면서 사람마다의 화면을 한 창에 모아 보여 줌
// 사람이 터미널에서 실행함 — 시험 코드는 안 베끼고 Playwright를 그대로 부름(화면은 scenario-hook.js가 보냄), 목록·의도는 docs/시나리오_시험_2026-12-05.md
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');
const { createRequire } = require('node:module');

const HERE = __dirname;
const REPO_DIR = path.join(HERE, '..', '..', '..');
const E2E_DIR = path.join(REPO_DIR, 'e2e');
const SPEC_DIR = path.join(E2E_DIR, 'tests', 'scenario');
const WALL_FILE = path.join(HERE, 'scenario-wall.html');
const HOOK_FILE = path.join(HERE, 'scenario-hook.js');
const SHOT_DIR = path.join(HERE, '..', '.run', 'scenario-watch', 'shots');
const TAKEN_PORTS = new Set([4000, 4100, 5173, 5174, 5273, 5274, 5275, 5395]);

const log = (text) => process.stdout.write(`[시나리오 관람] ${text}\n`);
const firstLine = (err) => String(err?.message ?? err ?? '알 수 없는 오류').split('\n')[0];

const HELP = `쓰는 법: node tools/시험도구/관람/scenario.js [--id S05-1[,S06-2]] [--players 5] [--plat pc|mobile|both] [--pause 1200] [--port 5396] [--no-window] [--list]
  --id 번호      볼 시나리오 번호 (쉼표로 여러 개, 예 S05-1,S07-3) — 안 주면 --players 또는 전부
  --players 인원 그 인원 판 4개만 (5~10)
  --plat 화면    pc(기본) | mobile | both
  --pause 밀리초 중요한 순간(사진 찍는 곳)마다 멈춰 보여 주는 시간 (기본 1200, 0이면 안 멈춤)
  --port 번호    관람 벽 포트 (기본 5396)
  --no-window    창을 안 띄움 — 주소만 알려 주고 시험이 끝나면 같이 끝남 (다른 브라우저로 볼 때·자동 확인용)
  --list         시나리오 24개 번호와 제목만 보여 줌`;

// 명령줄 인자 파싱 및 범위 검사
function parseArgs(argv) {
    const o = { ids: [], players: null, plat: 'pc', pause: 1200, port: 5396, window: true, list: false, help: false };
    for (let i = 0; i < argv.length; i += 1) {
        const a = argv[i];
        const next = () => String(argv[++i] ?? '').trim();
        if (a === '--id') o.ids.push(...next().split(',').map((s) => s.trim().toUpperCase()).filter(Boolean));
        else if (a === '--players') o.players = Number(next());
        else if (a === '--plat') o.plat = next().toLowerCase();
        else if (a === '--pause') o.pause = Number(next());
        else if (a === '--port') o.port = Number(next());
        else if (a === '--no-window') o.window = false;
        else if (a === '--list') o.list = true;
        else if (a === '--help' || a === '-h') o.help = true;
        else throw new Error(`모르는 옵션: ${a} (--help 참고)`);
    }
    for (const id of o.ids) {
        if (!/^S(0[5-9]|10)-[1-4]$/.test(id)) throw new Error(`--id는 S05-1 ~ S10-4 꼴이어야 함 (받음 ${id})`);
    }
    if (o.players !== null && !(Number.isInteger(o.players) && o.players >= 5 && o.players <= 10)) throw new Error('--players는 5~10 정수여야 함');
    if (!['pc', 'mobile', 'both'].includes(o.plat)) throw new Error(`--plat은 pc | mobile | both 중 하나여야 함 (받음 ${o.plat})`);
    if (!(Number.isFinite(o.pause) && o.pause >= 0 && o.pause <= 10_000)) throw new Error('--pause는 0~10000 밀리초여야 함');
    if (!(Number.isInteger(o.port) && o.port > 1024 && o.port < 65536)) throw new Error('--port는 1025~65535 정수여야 함');
    if (TAKEN_PORTS.has(o.port)) throw new Error(`${o.port}번 포트는 개발·e2e·관람 서버가 쓰는 포트 — 다른 포트를 고름`);
    return o;
}

// 시험 파일에서 시나리오 번호와 제목 읽기 (예 "S05-1" → "정원 7 방에 5명 → …")
function listScenarios() {
    const out = [];
    for (const name of fs.readdirSync(SPEC_DIR).filter((f) => /^s\d+\.spec\.js$/.test(f)).sort()) {
        const text = fs.readFileSync(path.join(SPEC_DIR, name), 'utf8');
        for (const m of text.matchAll(/test\(`(S\d\d-\d) \[\$\{plat\}\] ([^`]*?)\s*@scenario`/g)) out.push({ id: m[1], title: m[2] });
    }
    return out.sort((a, b) => a.id.localeCompare(b.id));
}

// 고른 시나리오만 돌게 하는 Playwright 제목 거르개 (제목 꼴: "S05-1 [pc] …")
function grepOf(o) {
    const ids = o.ids.length > 0 ? `(${o.ids.join('|')})` : (o.players ? `S${String(o.players).padStart(2, '0')}-\\d` : 'S\\d\\d-\\d');
    const plat = o.plat === 'both' ? '(pc|mobile)' : o.plat;
    return `${ids} \\[${plat}\\]`;
}

// 관람 벽 서버 — 시험 쪽(갈고리)이 보낸 화면·자막을 받아 보는 쪽(브라우저)에 실시간으로 흘려 줌
function startWall(port) {
    const viewers = new Set();
    const state = { run: null, joins: new Map(), roles: {}, frames: new Map(), caption: null, logs: [], done: null };

    const emit = (event) => {
        const line = `data: ${JSON.stringify(event)}\n\n`;
        for (const res of viewers) res.write(line);
    };
    const apply = (event) => {
        if (event.type === 'begin') {
            state.run = event; state.joins.clear(); state.roles = {}; state.frames.clear(); state.caption = null;
        } else if (event.type === 'join') state.joins.set(event.slot, event);
        else if (event.type === 'roles') state.roles = { ...state.roles, ...event.bySlot };
        else if (event.type === 'frame') state.frames.set(event.slot, event);
        else if (event.type === 'caption') state.caption = event;
        else if (event.type === 'log') { state.logs.push(event); if (state.logs.length > 200) state.logs.shift(); } else if (event.type === 'done') state.done = event;
        emit(event);
    };
    const readBody = (req, limit) => new Promise((resolve, reject) => {
        const chunks = [];
        let size = 0;
        req.on('data', (c) => { size += c.length; if (size > limit) { reject(new Error('너무 큼')); req.destroy(); } else chunks.push(c); });
        req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
        req.on('error', reject);
    });

    const server = http.createServer(async (req, res) => {
        try {
            const url = new URL(req.url, 'http://localhost');
            if (req.method === 'GET' && url.pathname === '/') {
                res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
                res.end(fs.readFileSync(WALL_FILE));
            } else if (req.method === 'GET' && url.pathname === '/events') {
                res.writeHead(200, { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-store', connection: 'keep-alive' });
                // 늦게 연 창도 지금 상태부터 보이게 다시 흘려 줌
                const replay = [state.run, ...state.joins.values(), Object.keys(state.roles).length > 0 ? { type: 'roles', bySlot: state.roles } : null,
                    ...state.frames.values(), state.caption, ...state.logs, state.done].filter(Boolean);
                for (const event of replay) res.write(`data: ${JSON.stringify(event)}\n\n`);
                viewers.add(res);
                req.on('close', () => viewers.delete(res));
            } else if (req.method === 'POST' && url.pathname === '/event') {
                apply(JSON.parse(await readBody(req, 64 * 1024)));
                res.writeHead(204).end();
            } else if (req.method === 'POST' && /^\/frame\/\d+$/.test(url.pathname)) {
                apply({ type: 'frame', slot: Number(url.pathname.split('/')[2]), data: await readBody(req, 8 * 1024 * 1024) });
                res.writeHead(204).end();
            } else {
                res.writeHead(404).end();
            }
        } catch {
            if (!res.headersSent) res.writeHead(400);
            res.end();
        }
    });

    return new Promise((resolve, reject) => {
        server.once('error', reject);
        // 내 컴퓨터에서만 열림 (다른 컴퓨터에서 못 들어옴)
        server.listen(port, '127.0.0.1', () => resolve({
            url: `http://localhost:${port}/`,
            apply,
            framesSeen: () => state.frames.size,
            close: () => new Promise((done) => { for (const res of viewers) res.end(); server.close(() => done()); }),
        }));
    });
}

// 자식(시험 실행기)과 그 아래 서버들까지 한꺼번에 끔
function killTree(child) {
    if (!child || child.exitCode !== null) return;
    if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true });
    else child.kill('SIGTERM');
}

async function main() {
    const o = parseArgs(process.argv.slice(2));
    if (o.help) { console.log(HELP); return 0; }
    const all = listScenarios();
    if (o.list) {
        for (const s of all) console.log(`${s.id}  ${s.title}`);
        console.log(`모두 ${all.length}개 (PC·모바일 따로 돌리면 ${all.length * 2}번)`);
        return 0;
    }
    for (const id of o.ids) {
        if (!all.some((s) => s.id === id)) throw new Error(`시나리오 ${id} 없음 (--list 로 목록 확인)`);
    }

    // 시험 DB·자원 확인은 6편 관람 도구(start.js)의 것을 그대로 씀
    const { checkResources, ensureDbContainer } = require('./start');
    await checkResources();
    const dbState = await ensureDbContainer(log);

    const wall = await startWall(o.port);
    log(`관람 벽: ${wall.url}`);

    let child = null;
    let browser = null;
    let closing = false;
    const cleanup = async () => {
        if (closing) return;
        closing = true;
        killTree(child);
        await browser?.close().catch(() => {});
        await wall.close().catch(() => {});
        if (dbState?.startedByUs) spawnSync('docker', ['stop', dbState.container], { windowsHide: true });
    };
    const onSignal = () => { cleanup().finally(() => process.exit(130)); };
    process.on('SIGINT', onSignal);
    process.on('SIGTERM', onSignal);

    if (o.window) {
        const { chromium } = createRequire(path.join(E2E_DIR, 'package.json'))('@playwright/test');
        browser = await chromium.launch({ headless: false, args: ['--start-maximized'] });
        const page = await (await browser.newContext({ viewport: null, locale: 'ko-KR' })).newPage();
        await page.goto(wall.url);
        page.on('close', () => {
            log('창이 닫혀 관람을 끝냄');
            cleanup().finally(() => process.exit(0));
        });
    }

    // 증거 사진 폴더(e2e/reports/scenario-shots)를 안 덮어쓰게 관람용 사진은 따로 둠, 보고서도 list만 (reports/html·results.json 안 건드림)
    const env = { ...process.env, SCENARIO_WATCH_HOOK: HOOK_FILE, SCENARIO_WATCH_URL: wall.url, SCENARIO_WATCH_PAUSE: String(o.pause), SCENARIO_SHOT_DIR: SHOT_DIR };
    delete env.E2E_RUN_ID;
    const args = [path.join(E2E_DIR, 'node_modules', '@playwright', 'test', 'cli.js'), 'test', 'tests/scenario',
        '--project=desktop', '--no-deps', '--trace', 'off', '--workers=1', '--retries=0', '--reporter=list', '-g', grepOf(o)];
    log(`시험 시작: ${grepOf(o)} (한 번에 하나씩, 서버·화면 빌드가 없으면 먼저 켜느라 몇 분 걸림)`);
    child = spawn(process.execPath, args, { cwd: E2E_DIR, env, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });

    // 시험 실행기 글을 터미널과 관람 벽 아래 기록 칸에 같이 보여 줌
    const pipeLines = (stream) => {
        let rest = '';
        stream.setEncoding('utf8');
        stream.on('data', (chunk) => {
            const lines = (rest + chunk).split(/\r?\n/);
            rest = lines.pop();
            for (const raw of lines) {
                // eslint-disable-next-line no-control-regex
                const line = raw.replace(/\u001b\[[0-9;]*[A-Za-z]/g, '').trimEnd();
                if (!line) continue;
                // 서버 요청 기록(한 판에 수천 줄)은 버림, 그 밖의 서버 글은 터미널에만, 시험 결과 줄은 벽에도
                const fromServer = /^\[(backend|desktop|mobile|admin)\]/.test(line);
                if (fromServer && /\b(GET|POST|PUT|PATCH|DELETE|OPTIONS) \/\S* \d{3}\b/.test(line)) continue;
                process.stdout.write(`${line}\n`);
                if (!fromServer) wall.apply({ type: 'log', line });
            }
        });
    };
    pipeLines(child.stdout);
    pipeLines(child.stderr);

    const code = await new Promise((resolve) => child.on('exit', (c) => resolve(c ?? 1)));
    wall.apply({ type: 'done', code });
    log(code === 0 ? '시험 끝: 모두 통과' : `시험 끝: 실패 있음 (코드 ${code})`);
    log(`화면을 받은 칸 수(마지막 시나리오): ${wall.framesSeen()}`);

    if (o.window && !closing) {
        log('창을 닫으면 끝남');
        await new Promise(() => {});
    }
    await cleanup();
    return code;
}

if (require.main === module) {
    main().then((code) => process.exit(code), (err) => {
        console.error(`[시나리오 관람] 시작 실패: ${firstLine(err)}`);
        process.exit(1);
    });
}

module.exports = { parseArgs, listScenarios, grepOf };
