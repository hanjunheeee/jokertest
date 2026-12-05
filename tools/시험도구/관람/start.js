#!/usr/bin/env node
'use strict';

// 순수 PC 자동 관람 도구 진입점 파일 — 자원·PC 빌드·시험 백엔드(4100)·프록시·브라우저·감독 엔진을 순서대로 켬
// 사람이 터미널에서 실행함 — 끝날 때 임시 계정(global-teardown)과 내가 켠 4100 서버만 정리(4000·joker_dev 안 건드림)
process.env.E2E_RUN_ID = process.env.E2E_RUN_ID || `theater${Date.now().toString(36)}`;

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');
const { createRequire } = require('node:module');

const { startServer } = require('./server');
const { loadStories } = require('./parser');
const { createDirector } = require('./director');

const HERE = __dirname;
const REPO_DIR = path.join(HERE, '..', '..', '..');
const E2E_DIR = path.join(REPO_DIR, 'e2e');
const EYECHECK_LIB = path.join(HERE, '..', '눈확인', 'lib');
const MULTI_DIR = path.join(HERE, '..', '여러계정');
const DESKTOP_BUILD = path.join(HERE, '..', '.run', 'multi', 'front', 'desktop');
const BUILD_MARK = 'multi-build.json';
const STORIES_DIR = path.join(REPO_DIR, 'docs', '관람_스토리');
const DESKTOP_SOURCES = ['frontend/src', 'frontend/index.html', 'frontend/vite.config.js'];
const TAKEN_PORTS = new Set([4000, 4100, 5173, 5174, 5273, 5274, 5275]);

const e2eRequire = createRequire(path.join(E2E_DIR, 'package.json'));
const fromE2e = (rel) => require(path.join(E2E_DIR, rel));
const log = (text) => process.stdout.write(`[관람] ${text}\n`);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const firstLine = (err) => String(err?.message ?? err ?? '알 수 없는 오류').split('\n')[0];

const HELP = `쓰는 법: node tools/시험도구/관람/start.js [--story 01|all] [--speed 1] [--port 5395] [--cast] [--selfcheck]
  --story ID     실행할 편 번호 01~06 또는 all (기본 all)
  --speed 배속   진행 속도 0.5 | 1 | 2 (기본 1)
  --port 번호    관람 프록시 포트 (기본 5395, 개발·e2e 포트 회피)
  --cast         백그라운드 무대를 http://localhost:5395/ 로 실시간 화면 송출 (브라우저 패널·외부 창 관람용)
  --selfcheck    창 없는 헤드리스 빠른 전체 검증 (통과 0 / 실패 1 종료)
  --no-build     기존 PC 빌드본을 그대로 씀 (없으면 중단)`;

// 명령줄 인자 파싱 및 범위 검사
function parseArgs(argv) {
    const o = { story: 'all', speed: 1, port: 5395, cast: false, selfcheck: false, build: true, help: false };
    for (let i = 0; i < argv.length; i += 1) {
        const a = argv[i];
        const next = () => argv[++i];
        if (a === '--story') o.story = String(next() ?? 'all').trim();
        else if (a === '--speed') o.speed = Number(next());
        else if (a === '--port') o.port = Number(next());
        else if (a === '--cast') o.cast = true;
        else if (a === '--selfcheck') o.selfcheck = true;
        else if (a === '--no-build') o.build = false;
        else if (a === '--help' || a === '-h') o.help = true;
        else throw new Error(`모르는 옵션: ${a} (--help 참고)`);
    }

    if (o.story.toLowerCase() !== 'all') {
        if (/^\d+$/.test(o.story)) o.story = o.story.padStart(2, '0');
        else throw new Error(`--story는 01~06 또는 all 이어야 함 (받음 ${o.story})`);
    }
    if (![0.5, 1, 2].includes(o.speed)) throw new Error(`--speed는 0.5 | 1 | 2 중 하나여야 함 (받음 ${o.speed})`);
    if (!(Number.isInteger(o.port) && o.port > 1024 && o.port < 65536)) throw new Error('--port는 1025~65535 정수여야 함');
    if (TAKEN_PORTS.has(o.port)) throw new Error(`${o.port}번 포트는 개발·e2e 서버가 쓰는 포트 — 다른 포트를 고름`);
    return o;
}

// 실행 전 CPU(<=85%)와 여유 RAM(>=4GB) 확인 — 무거운 브라우저 10칸 실행 전 과부하 막기
async function checkResources() {
    const freeGb = os.freemem() / (1024 ** 3);
    const snap = () => os.cpus().reduce((acc, cpu) => {
        const t = cpu.times;
        const total = t.user + t.nice + t.sys + t.idle + t.irq;
        return { idle: acc.idle + t.idle, total: acc.total + total };
    }, { idle: 0, total: 0 });
    const a = snap();
    await sleep(250);
    const b = snap();
    const dTotal = Math.max(1, b.total - a.total);
    const cpuPct = Math.round(((dTotal - (b.idle - a.idle)) / dTotal) * 100);
    log(`시스템 상태: CPU ${cpuPct}%, 여유 RAM ${freeGb.toFixed(2)} GB`);
    if (cpuPct > 85) throw new Error(`CPU 사용률이 높음 (${cpuPct}% > 85%)`);
    if (freeGb < 4) throw new Error(`여유 RAM 부족 (${freeGb.toFixed(2)} GB < 4 GB)`);
}

// 폴더 안 가장 최근 수정 시각 구하기 (node_modules·dist 제외)
function newestMtime(targets) {
    let newest = 0;
    const visit = (target) => {
        let stat;
        try { stat = fs.statSync(target); } catch { return; }
        if (stat.isFile()) { newest = Math.max(newest, stat.mtimeMs); return; }
        if (!stat.isDirectory()) return;
        for (const entry of fs.readdirSync(target)) {
            if (entry === 'node_modules' || entry === 'dist') continue;
            visit(path.join(target, entry));
        }
    };
    targets.forEach(visit);
    return newest;
}

// PC 빌드본 재사용 가능 여부 확인 (다시 빌드 필요 시 이유 문자열)
function desktopStaleReason() {
    if (!fs.existsSync(path.join(DESKTOP_BUILD, 'index.html'))) return 'PC 빌드본 없음';
    let mark;
    try { mark = JSON.parse(fs.readFileSync(path.join(DESKTOP_BUILD, BUILD_MARK), 'utf8')); } catch { return '빌드 표시 없음'; }
    const watched = [...DESKTOP_SOURCES.map((p) => path.join(REPO_DIR, p)), path.join(MULTI_DIR, 'build.mjs')];
    if (!(newestMtime(watched) <= mark.builtAt)) return 'PC 화면 코드가 빌드본보다 새로움';
    return null;
}

// PC 화면만 빌드 (모바일은 빌드하지 않음)
function buildDesktop() {
    return new Promise((resolve, reject) => {
        const started = Date.now();
        log('PC 화면 빌드 시작 (1~3분)…');
        fs.mkdirSync(path.dirname(DESKTOP_BUILD), { recursive: true });
        const child = spawn(
            process.execPath,
            [path.join(MULTI_DIR, 'build.mjs'), 'desktop', DESKTOP_BUILD],
            { cwd: path.join(REPO_DIR, 'frontend'), stdio: 'inherit' },
        );
        child.on('error', reject);
        child.on('exit', (code) => {
            if (code !== 0) { reject(new Error(`PC 화면 빌드 실패 (code ${code})`)); return; }
            fs.writeFileSync(path.join(DESKTOP_BUILD, BUILD_MARK), `${JSON.stringify({ builtAt: started })}\n`);
            log(`PC 화면 빌드 끝 (${Math.round((Date.now() - started) / 1000)}초)`);
            resolve();
        });
    });
}

// PC 빌드본 점검 뒤 낡았으면 재빌드
async function ensureDesktopBuild(allowBuild) {
    const why = desktopStaleReason();
    if (!why) { log('PC 화면: 있던 빌드본 재사용'); return; }
    if (!allowBuild) {
        if (why === 'PC 빌드본 없음') throw new Error('PC 빌드본이 없고 --no-build가 지정됨');
        log(`PC 화면: --no-build라 기존 빌드본 사용 (${why})`);
        return;
    }
    log(`PC 화면 다시 빌드: ${why}`);
    await buildDesktop();
}

// docker CLI 한 번 실행해 결과 돌려줌 (창 숨김)
function runDocker(args) {
    return spawnSync('docker', args, { encoding: 'utf8', windowsHide: true });
}

// Docker 데몬 자체가 꺼져 난 오류인지 판별
function isDockerDaemonDown(res) {
    if (res?.error?.code === 'ENOENT') return true;
    const text = `${res?.stderr ?? ''}\n${res?.stdout ?? ''}\n${res?.error?.message ?? ''}`;
    return /docker_engine|dockerDesktopLinuxEngine|Cannot connect to the Docker daemon|Is the docker daemon running|failed to connect to the docker API|error during connect|The system cannot find the file specified/i.test(text);
}

// 꺼져 있는 시험 DB 컨테이너를 필요할 때만 켜고 내가 켰는지 기억해 둠
async function ensureDbContainer(logFn = log, apiUrl = 'http://localhost:4100') {
    const dbContainer = process.env.E2E_DB_CONTAINER || 'jokertest-db-1';
    try {
        const res = await fetch(`${apiUrl}/health`, { signal: AbortSignal.timeout(1500) });
        if (res.status < 500) return { startedByUs: false, container: dbContainer };
    } catch { /* 4100이 아직 안 떴으면 아래에서 DB 컨테이너 상태를 확인함 */ }

    const inspect = runDocker(['inspect', '-f', '{{.State.Running}}', dbContainer]);
    if (inspect.error || inspect.status !== 0) {
        if (isDockerDaemonDown(inspect)) {
            throw new Error('Docker Desktop이 꺼져 있음 — Docker를 켠 뒤 다시 실행해 주세요');
        }
        throw new Error(`시험 DB 컨테이너(${dbContainer})를 못 찾음 — 먼저 e2e에서 db:setup을 실행해 주세요`);
    }

    if (String(inspect.stdout ?? '').trim() === 'true') {
        return { startedByUs: false, container: dbContainer };
    }

    logFn(`시험 DB 컨테이너(${dbContainer}) 켜는 중…`);
    const started = runDocker(['start', dbContainer]);
    if (started.error || started.status !== 0) {
        if (isDockerDaemonDown(started)) {
            throw new Error('Docker Desktop이 꺼져 있음 — Docker를 켠 뒤 다시 실행해 주세요');
        }
        throw new Error(`시험 DB 컨테이너(${dbContainer}) 켜기 실패: ${firstLine(started.stderr || started.error)}`);
    }

    const deadline = Date.now() + 30_000;
    let ready = false;
    while (Date.now() < deadline) {
        const ping = runDocker(['exec', dbContainer, 'mysqladmin', 'ping', '-h', '127.0.0.1', '--silent']);
        if (ping.status === 0) { ready = true; break; }
        await sleep(1000);
    }
    if (!ready) {
        runDocker(['stop', dbContainer]);
        throw new Error(`시험 DB 컨테이너(${dbContainer})가 30초 안에 응답하지 않음`);
    }

    logFn(`시험 DB 컨테이너(${dbContainer}) 준비됨`);
    return { startedByUs: true, container: dbContainer };
}

// 백그라운드 터미널(SW_HIDE)에서 실행해도 윈도우 화면 맨 앞에 최대화 창을 강제로 띄움
async function showWindowInFront(browser, context, shellPage) {
    try {
        const cdp = await context.newCDPSession(shellPage);
        const { windowId } = await cdp.send('Browser.getWindowForTarget');
        await cdp.send('Browser.setWindowBounds', { windowId, bounds: { windowState: 'normal' } }).catch(() => {});
        await cdp.send('Browser.setWindowBounds', { windowId, bounds: { windowState: 'maximized' } }).catch(() => {});
        await cdp.detach().catch(() => {});
    } catch { /* CDP 미지원 환경 무시 */ }
    await shellPage.bringToFront().catch(() => {});

    if (process.platform !== 'win32') return;
    const pid = browser?.process?.()?.pid ?? 0;
    const psScript = `
Add-Type @"
using System;
using System.Runtime.InteropServices;
using System.Text;
public static class WinShow {
    public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);
    [DllImport("user32.dll")] public static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);
    [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);
    [DllImport("user32.dll", CharSet=CharSet.Auto)] public static extern int GetClassName(IntPtr hWnd, StringBuilder lpClassName, int nMaxCount);
    [DllImport("user32.dll", CharSet=CharSet.Auto)] public static extern int GetWindowText(IntPtr hWnd, StringBuilder lpString, int nMaxCount);
    [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
    [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
}
"@
$targetPid = ${Number(pid) || 0}
[WinShow]::EnumWindows({
    param($h, $l)
    $wpid = [uint32]0
    [void][WinShow]::GetWindowThreadProcessId($h, [ref]$wpid)
    $cls = New-Object System.Text.StringBuilder 128
    [void][WinShow]::GetClassName($h, $cls, 128)
    $txt = New-Object System.Text.StringBuilder 256
    [void][WinShow]::GetWindowText($h, $txt, 256)
    if ($cls.ToString() -eq 'Chrome_WidgetWin_1' -and (($targetPid -gt 0 -and $wpid -eq $targetPid) -or $txt.ToString().Contains('자동 스토리 관람'))) {
        if ($txt.ToString().Length -gt 0) {
            [void][WinShow]::ShowWindow($h, 9)
            [void][WinShow]::ShowWindow($h, 3)
            [void][WinShow]::SetForegroundWindow($h)
        }
    }
    return $true
}, [IntPtr]::Zero) | Out-Null
`;
    spawnSync('powershell', ['-NoProfile', '-Command', psScript], { encoding: 'utf8', windowsHide: true });
}

// 전체 관람 실행기 구동 및 종료 시 자원·계정·서버 안전 정리
async function main() {
    const o = parseArgs(process.argv.slice(2));
    if (o.help) { console.log(HELP); return; }

    await checkResources();

    const stories = loadStories(STORIES_DIR);
    if (stories.length === 0) throw new Error(`스토리 파일 없음: ${STORIES_DIR}`);
    if (o.story !== 'all' && !stories.some((s) => s.id === o.story)) {
        throw new Error(`스토리 ${o.story}번 없음 (있는 편: ${stories.map((s) => s.id).join(', ')})`);
    }

    await ensureDesktopBuild(o.build);

    const eyecheckPaths = require(path.join(EYECHECK_LIB, 'paths'));
    const { Servers } = require(path.join(EYECHECK_LIB, 'servers'));
    const { E2E } = fromE2e('helpers/env');
    const outside = fromE2e('helpers/outside');
    const { chromium } = e2eRequire('@playwright/test');

    fs.mkdirSync(eyecheckPaths.RUN_DIR, { recursive: true });
    fs.mkdirSync(path.join(HERE, '..', '.run', 'theater', 'shots'), { recursive: true });

    Servers.cleanStale(log);
    const servers = new Servers({ runId: process.env.E2E_RUN_ID, log });

    let server = null;
    let browser = null;
    let context = null;
    let director = null;
    let castTimer = null;
    let dbState = null;
    let setupDone = false;
    let cleaning = null;

    const cleanup = () => {
        if (cleaning) return cleaning;
        cleaning = (async () => {
            log('정리 중: 감독·브라우저·프록시·시험 계정·4100 서버 닫기');
            if (castTimer) { clearInterval(castTimer); castTimer = null; }
            await director?.cleanup().catch(() => {});
            await context?.close().catch(() => {});
            await browser?.close().catch(() => {});
            await server?.close().catch(() => {});
            if (setupDone) {
                await fromE2e('helpers/global-teardown')().catch((err) => {
                    log(`시험 계정 정리 실패 (다음 global-setup이 지움): ${firstLine(err)}`);
                });
            }
            servers.stopAll();
            // 우리가 켠 DB 컨테이너만 맨 마지막에 다시 끔 (원래 켜져 있던 DB는 안 건드림)
            if (dbState?.startedByUs) {
                log(`시험 DB 컨테이너(${dbState.container}) 끄는 중…`);
                const stopped = runDocker(['stop', dbState.container]);
                if (stopped.status !== 0) {
                    log(`시험 DB 컨테이너(${dbState.container}) 정지 실패: ${firstLine(stopped.stderr || stopped.error)}`);
                }
            }
        })();
        return cleaning;
    };

    const onSignal = () => {
        cleanup().finally(() => process.exit(130));
    };
    process.on('SIGINT', onSignal);
    process.on('SIGTERM', onSignal);

    let exitCode = 0;
    try {
        dbState = await ensureDbContainer(log, E2E.apiUrl);
        await servers.ensure('backend');
        await fromE2e('helpers/global-setup')();
        setupDone = true;

        const firstStory = o.story === 'all' ? stories[0] : stories.find((s) => s.id === o.story);
        const firstCount = firstStory.playerCount + (Number(firstStory.extraPlayers) || 0);

        server = await startServer({
            port: o.port,
            apiUrl: E2E.apiUrl,
            desktopBuild: DESKTOP_BUILD,
            publicDir: path.join(REPO_DIR, 'frontend', 'public'),
            shellFile: path.join(HERE, 'shell.html'),
            slotScript: path.join(HERE, 'slot.js'),
            count: firstCount,
            castMode: o.cast,
            directorState: {
                storyId: firstStory.id,
                storyTitle: firstStory.title,
                stories: stories.map((s) => ({ id: s.id, title: s.title, playerCount: s.playerCount })),
                speed: o.speed,
                autoFollow: true,
            },
            log,
        });
        log(`관람 겉 화면: ${o.cast ? `http://localhost:${o.port}/` : server.shellUrl} (시험 백엔드 ${E2E.apiUrl})`);

        const runHeadless = o.selfcheck || o.cast;
        const launchArgs = [
            ...outside.chromiumArgs(),
            '--autoplay-policy=no-user-gesture-required',
            ...(runHeadless ? ['--mute-audio'] : ['--start-maximized']),
        ];
        browser = await chromium.launch({ headless: runHeadless, args: launchArgs });
        context = await browser.newContext({
            viewport: runHeadless ? { width: 1440, height: 860 } : null,
            locale: 'ko-KR',
        });
        if (String(process.env.E2E_OUTSIDE_ROUTE ?? '').toLowerCase() === 'all') {
            await outside.guardContext(context);
        }

        const shellPage = await context.newPage();
        const hostUrl = o.cast ? `${server.shellUrl}?host=1&bare=1` : server.shellUrl;
        await shellPage.goto(hostUrl, { waitUntil: 'domcontentloaded' });
        await shellPage.waitForSelector('#stage', { timeout: 15_000 });

        if (o.cast) {
            let lastSentAt = 0;
            const cdp = await context.newCDPSession(shellPage);
            cdp.on('Page.screencastFrame', ({ data, sessionId }) => {
                const now = Date.now();
                if (now - lastSentAt >= 65) {
                    lastSentAt = now;
                    server.pushStreamFrame(data);
                }
                cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
            });
            await cdp.send('Page.startScreencast', {
                format: 'jpeg',
                quality: 82,
                maxWidth: 1440,
                maxHeight: 860,
                everyNthFrame: 1,
            });
            const initBuf = await shellPage.screenshot({ type: 'jpeg', quality: 82 }).catch(() => null);
            if (initBuf) {
                lastSentAt = Date.now();
                server.pushStreamFrame(initBuf.toString('base64'));
            }
            castTimer = setInterval(async () => {
                if (Date.now() - lastSentAt < 650) return;
                const buf = await shellPage.screenshot({ type: 'jpeg', quality: 80 }).catch(() => null);
                if (buf) {
                    lastSentAt = Date.now();
                    server.pushStreamFrame(buf.toString('base64'));
                }
            }, 650);
        } else if (!o.selfcheck) {
            await showWindowInFront(browser, context, shellPage);
            shellPage.on('close', () => {
                log('창이 닫혀 관람을 종료함');
                cleanup().finally(() => process.exit(0));
            });
        }

        director = createDirector({
            server,
            shellPage,
            context,
            stories,
            selfcheck: o.selfcheck,
            speed: o.speed,
            log,
        });

        const results = await director.run({ storyArg: o.story });
        if (o.selfcheck) {
            const failed = results.filter((r) => !r.ok);
            log('\n=== selfcheck 결과 요약 ===');
            for (const r of results) {
                log(`${r.ok ? '통과' : '실패'}  ${r.id}편 (${(r.ms / 1000).toFixed(1)}초)  ${r.title}${r.error ? ` — ${r.error}` : ''}`);
            }
            log(`합계: ${results.length - failed.length}/${results.length} 통과`);
            exitCode = failed.length > 0 ? 1 : 0;
        }
    } catch (err) {
        log(`오류로 중단: ${firstLine(err)}`);
        exitCode = 1;
    } finally {
        await cleanup();
    }

    process.exit(exitCode);
}

if (require.main === module) {
    main().catch((err) => {
        console.error(`[관람] 시작 실패: ${firstLine(err)}`);
        process.exit(1);
    });
}

module.exports = { parseArgs, checkResources, desktopStaleReason, ensureDbContainer };
