'use strict';

// 관람 모드 프록시·감독 상태 서버 파일 — 순수 PC 빌드본만 서빙하고 한 포트에서 겉 화면·칸 화면·백엔드 넘기기를 맡음
// director.js·start.js·check-shell.js가 부름 — 칸마다 p<n>.multi.localhost 주소로 쿠키·저장소를 갈라 줌
const fs = require('node:fs');
const http = require('node:http');
const net = require('node:net');
const path = require('node:path');

const SHELL_HOST = 'multi.localhost';
const SLOT_HOST = /^p(\d{1,2})\.multi\.localhost$/i;
const MAX_SLOTS = 10;
const SPEEDS = new Set([0.5, 1, 2]);
const STATUSES = new Set(['alive', 'dead', 'out', 'lobby']);

// 백엔드로 넘길 경로 첫 마디 — 화면 라우트(/lobby, /ingame 등)와 안 겹침
const API_PREFIXES = new Set(['auth', 'user', 'friends', 'game', 'economy', 'notifications', 'reports', 'inquiries', 'health', 'socket.io']);

const MIME = Object.freeze({
    '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.map': 'application/json; charset=utf-8',
    '.txt': 'text/plain; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
    '.gif': 'image/gif', '.webp': 'image/webp', '.avif': 'image/avif', '.ico': 'image/x-icon', '.mp3': 'audio/mpeg',
    '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.m4a': 'audio/mp4', '.mp4': 'video/mp4', '.webm': 'video/webm',
    '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.otf': 'font/otf', '.wasm': 'application/wasm',
    '.webmanifest': 'application/manifest+json',
});

const firstSegment = (pathname) => pathname.split('/')[1] ?? '';

// 감독 상태 기본값 — 겉 화면과 감독(director.js)이 같이 보는 단일 원천
function defaultDirectorState() {
    return {
        storyId: '01',
        storyTitle: '준비 중',
        stories: [],
        count: 5,
        sceneNo: 0,
        totalScenes: 0,
        subtitle: '관람 준비 중…',
        expectText: '',
        actingSlot: 1,
        cameraSlot: 1,
        autoFollow: true,
        gridMode: false,
        paused: false,
        pauseReason: null,
        errorText: null,
        speed: 1,
        requestedStoryId: null,
        players: [],
    };
}

function cloneDirectorState(state) {
    return {
        ...state,
        stories: state.stories.map((s) => ({ ...s })),
        players: state.players.map((p) => ({ ...p })),
    };
}

function clampInt(value, min, max) {
    const n = Number(value);
    if (!Number.isInteger(n) || n < min || n > max) return null;
    return n;
}

// 감독 상태 패치 다듬기 — 잘못된 값은 걸러 내고 actingSlot만 바뀌면 cameraSlot도 같이 맞춤
function cleanDirectorState(patch, base = defaultDirectorState()) {
    const out = cloneDirectorState(base);
    if (!patch || typeof patch !== 'object') return out;

    if (typeof patch.storyId === 'string' && patch.storyId.trim()) out.storyId = patch.storyId.trim().slice(0, 40);
    if (typeof patch.storyTitle === 'string') out.storyTitle = patch.storyTitle.slice(0, 120);
    if (Array.isArray(patch.stories)) {
        out.stories = patch.stories
            .filter((s) => s && typeof s === 'object' && String(s.id ?? '').trim())
            .map((s) => ({
                id: String(s.id).trim().slice(0, 40),
                title: String(s.title ?? '').slice(0, 120),
                playerCount: clampInt(s.playerCount, 1, MAX_SLOTS) ?? 5,
            }));
    }

    const count = clampInt(patch.count, 1, MAX_SLOTS);
    if (count !== null) out.count = count;

    const sceneNo = clampInt(patch.sceneNo, 0, 100_000);
    if (sceneNo !== null) out.sceneNo = sceneNo;

    const totalScenes = clampInt(patch.totalScenes, 0, 100_000);
    if (totalScenes !== null) out.totalScenes = totalScenes;

    if (typeof patch.subtitle === 'string') out.subtitle = patch.subtitle.slice(0, 300);
    if (typeof patch.expectText === 'string') out.expectText = patch.expectText.slice(0, 200);

    const nextFollow = typeof patch.autoFollow === 'boolean' ? patch.autoFollow : out.autoFollow;
    const actingSlot = clampInt(patch.actingSlot, 1, MAX_SLOTS);
    if (actingSlot !== null) {
        out.actingSlot = actingSlot;
        // 자동 따라가기 중이고 cameraSlot을 따로 안 줬을 때만 행동자 화면으로 맞춤
        if (patch.cameraSlot === undefined && nextFollow) out.cameraSlot = actingSlot;
    }

    const cameraSlot = clampInt(patch.cameraSlot, 1, MAX_SLOTS);
    if (cameraSlot !== null) out.cameraSlot = cameraSlot;

    if (typeof patch.autoFollow === 'boolean') out.autoFollow = patch.autoFollow;
    if (typeof patch.gridMode === 'boolean') out.gridMode = patch.gridMode;
    if (typeof patch.paused === 'boolean') out.paused = patch.paused;

    if (patch.errorText === null) out.errorText = null;
    else if (typeof patch.errorText === 'string') out.errorText = patch.errorText.trim() ? patch.errorText.slice(0, 500) : null;

    if (patch.pauseReason === null || patch.pauseReason === 'user' || patch.pauseReason === 'error') {
        out.pauseReason = patch.pauseReason;
    } else if (patch.paused === true && patch.pauseReason === undefined) {
        out.pauseReason = out.errorText ? 'error' : 'user';
    } else if (patch.paused === false && patch.pauseReason === undefined) {
        out.pauseReason = null;
    }

    const speed = Number(patch.speed);
    if (SPEEDS.has(speed)) out.speed = speed;

    if (patch.requestedStoryId === null || patch.requestedStoryId === '') out.requestedStoryId = null;
    else if (typeof patch.requestedStoryId === 'string') out.requestedStoryId = patch.requestedStoryId.trim().slice(0, 40);

    if (Array.isArray(patch.players)) {
        out.players = patch.players
            .filter((p) => p && typeof p === 'object' && clampInt(p.slot, 1, MAX_SLOTS) !== null)
            .map((p) => ({
                slot: Number(p.slot),
                nickname: typeof p.nickname === 'string' ? p.nickname.slice(0, 32) : '',
                role: typeof p.role === 'string' ? p.role.slice(0, 24) : '',
                status: STATUSES.has(p.status) ? p.status : 'lobby',
            }));
    }

    return out;
}

// 주소 경로 → 폴더 안 실제 파일 (상위 폴더 탈출 막기), 없으면 null
function fileUnder(root, pathname) {
    if (!root) return null;
    const target = path.resolve(root, `.${pathname}`);
    if (target !== root && !target.startsWith(root + path.sep)) return null;
    try {
        const stat = fs.statSync(target);
        return stat.isFile() ? { file: target, stat } : null;
    } catch {
        return null;
    }
}

// 파일 보내기: ETag·Range(소리·영상 넘기기용)까지 지원
function sendFile(req, res, { file, stat }, cacheControl) {
    const etag = `W/"${stat.size.toString(16)}-${Math.floor(stat.mtimeMs).toString(16)}"`;
    const headers = {
        'Content-Type': MIME[path.extname(file).toLowerCase()] ?? 'application/octet-stream',
        'Cache-Control': cacheControl,
        'Accept-Ranges': 'bytes',
        ETag: etag,
    };
    if (req.headers['if-none-match'] === etag) { res.writeHead(304, headers); res.end(); return; }
    let start = 0;
    let end = stat.size - 1;
    let status = 200;
    const m = /^bytes=(\d*)-(\d*)$/.exec(String(req.headers.range ?? '').trim());
    if (m && (m[1] !== '' || m[2] !== '')) {
        if (m[1] === '') start = Math.max(0, stat.size - Number(m[2]));
        else { start = Number(m[1]); if (m[2] !== '') end = Math.min(end, Number(m[2])); }
        if (start > end || start >= stat.size) { res.writeHead(416, { ...headers, 'Content-Range': `bytes */${stat.size}` }); res.end(); return; }
        status = 206;
        headers['Content-Range'] = `bytes ${start}-${end}/${stat.size}`;
    }
    headers['Content-Length'] = String(stat.size === 0 ? 0 : end - start + 1);
    res.writeHead(status, headers);
    if (req.method === 'HEAD' || stat.size === 0) { res.end(); return; }
    fs.createReadStream(file, { start, end }).on('error', () => res.destroy()).pipe(res);
}

function sendText(res, status, type, body, extra = {}) {
    res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store', ...extra });
    res.end(body);
}

// 백엔드 넘김 머리말 정리: 우리 칸 Origin·Referer만 빼고 다른 사이트 Origin은 그대로 넘겨 백엔드 검사 유지
function forwardHeaders(req, api, port) {
    const headers = { ...req.headers, host: api.host };
    const own = new RegExp(`^http://p\\d{1,2}\\.multi\\.localhost:${port}(/|$)`, 'i');
    if (own.test(String(headers.origin ?? ''))) delete headers.origin;
    if (own.test(String(headers.referer ?? ''))) delete headers.referer;
    return headers;
}

// 백엔드 Set-Cookie에서 Domain을 떼어 칸마다 쿠키가 따로 남게 함
function slotCookies(rawHeaders) {
    const out = [];
    for (let i = 0; i < rawHeaders.length; i += 2) {
        const key = rawHeaders[i];
        let value = rawHeaders[i + 1];
        if (key.toLowerCase() === 'set-cookie') value = value.replace(/;\s*domain=[^;]*/gi, '');
        out.push(key, value);
    }
    return out;
}

/**
 * 관람 도구 서버 켜기 (순수 PC 전용)
 * @param {{ port?:number, apiUrl:string, desktopBuild?:string, buildDir?:string, builds?:{desktop?:string}, publicDir?:string, shellFile?:string, slotScript?:string, count?:number, directorState?:object, log?:(s:string)=>void }} o
 */
function startServer(o) {
    const log = o.log ?? (() => {});
    if (!o.apiUrl) throw new Error('apiUrl이 필요함');
    const api = new URL(o.apiUrl);
    if (api.protocol !== 'http:') throw new Error(`apiUrl은 http 주소만 됨 (받음 ${o.apiUrl})`);
    const apiPort = Number(api.port || 80);

    const rawBuild = o.desktopBuild ?? o.buildDir ?? o.builds?.desktop;
    if (!rawBuild) throw new Error('desktopBuild(또는 builds.desktop) 폴더가 필요함');
    const desktopBuild = path.resolve(rawBuild);
    const publicDir = o.publicDir ? path.resolve(o.publicDir) : null;
    const shellFile = path.resolve(o.shellFile ?? path.join(__dirname, 'shell.html'));
    const slotScript = path.resolve(o.slotScript ?? path.join(__dirname, 'slot.js'));

    let actualPort = Number(o.port ?? 5395);
    const agent = new http.Agent({ keepAlive: true, maxSockets: 256 });

    let directorState = defaultDirectorState();
    if (o.directorState) directorState = cleanDirectorState(o.directorState, directorState);
    if (o.count !== undefined) directorState = cleanDirectorState({ count: o.count }, directorState);

    const sseClients = new Set();
    const frameClients = new Set();
    let latestFrameB64 = '';
    const controlListeners = new Set();
    const cutSlots = new Set();
    const slotConns = new Map();
    const slotSocketSeqs = new Map();

    // 칸별 열린 소켓·폴링 연결 등록 (네트워크 끊기 테스트 때 즉시 끊기 위함)
    const trackSlotConn = (slotNo, conn) => {
        const n = Number(slotNo);
        let set = slotConns.get(n);
        if (!set) { set = new Set(); slotConns.set(n, set); }
        set.add(conn);
        return () => {
            const cur = slotConns.get(n);
            if (!cur) return;
            cur.delete(conn);
            if (cur.size === 0) slotConns.delete(n);
        };
    };

    // 특정 칸의 /socket.io 연결 차단 + 열린 소켓 즉시 끊기
    const cutSlotNetwork = (slotNo) => {
        const n = Number(slotNo);
        cutSlots.add(n);
        const set = slotConns.get(n);
        if (!set) return;
        for (const conn of [...set]) {
            try { conn.destroy(); } catch { /* 이미 닫힘 */ }
        }
        slotConns.delete(n);
    };

    // 특정 칸의 /socket.io 차단 해제 (클라이언트 자동 재연결 유도)
    const restoreSlotNetwork = (slotNo) => {
        cutSlots.delete(Number(slotNo));
    };

    const slotSocketSeq = (slotNo) => slotSocketSeqs.get(Number(slotNo)) || 0;

    const getDirectorState = () => cloneDirectorState(directorState);

    const broadcastState = () => {
        if (sseClients.size === 0) return;
        const payload = `data: ${JSON.stringify(directorState)}\n\n`;
        for (const client of sseClients) {
            try { client.write(payload); } catch { sseClients.delete(client); }
        }
    };

    // 원격 관람 창(브라우저 패널·외부 브라우저)으로 실시간 무대 JPEG 프레임 송출
    const pushStreamFrame = (base64Jpeg) => {
        if (typeof base64Jpeg !== 'string' || !base64Jpeg) return;
        latestFrameB64 = base64Jpeg;
        if (frameClients.size === 0) return;
        const payload = `data: ${base64Jpeg}\n\n`;
        for (const client of frameClients) {
            try { client.write(payload); } catch { frameClients.delete(client); }
        }
    };

    const patchDirectorState = (patch) => {
        directorState = cleanDirectorState(patch, directorState);
        broadcastState();
        return getDirectorState();
    };

    const onControl = (fn) => {
        if (typeof fn !== 'function') throw new Error('onControl 콜백은 함수여야 함');
        controlListeners.add(fn);
        return () => controlListeners.delete(fn);
    };

    const applyControl = (action, value) => {
        if (action === 'togglePause') {
            const nextPaused = typeof value === 'boolean' ? value : !directorState.paused;
            patchDirectorState(nextPaused
                ? { paused: true, pauseReason: directorState.errorText ? 'error' : 'user' }
                : { paused: false, pauseReason: null, errorText: null });
        } else if (action === 'resumeFromError') {
            patchDirectorState({ paused: false, pauseReason: null, errorText: null });
        } else if (action === 'setSpeed') {
            patchDirectorState({ speed: Number(value) });
        } else if (action === 'setAutoFollow') {
            const on = Boolean(value);
            patchDirectorState(on
                ? { autoFollow: true, gridMode: false, cameraSlot: directorState.actingSlot }
                : { autoFollow: false });
        } else if (action === 'selectSlot') {
            const slot = clampInt(value, 1, directorState.count || MAX_SLOTS);
            if (slot !== null) patchDirectorState({ autoFollow: false, gridMode: false, cameraSlot: slot });
        } else if (action === 'setGrid') {
            patchDirectorState({ gridMode: Boolean(value) });
        } else if (action === 'selectStory') {
            patchDirectorState({ requestedStoryId: value == null || value === '' ? null : String(value) });
        }

        const snapshot = getDirectorState();
        for (const fn of controlListeners) {
            try {
                Promise.resolve(fn({ action, value, state: snapshot })).catch((err) => log(`제어 콜백 오류(${action}): ${err.message}`));
            } catch (err) {
                log(`제어 콜백 오류(${action}): ${err.message}`);
            }
        }
        return snapshot;
    };

    // PC index.html에 slot.js 끼우기 — 빌드 폴더 원본은 안 고치고 보낼 때만 바꿈
    let cachedIndex = null;
    const slotIndex = () => {
        const file = path.join(desktopBuild, 'index.html');
        const stat = fs.statSync(file);
        if (cachedIndex && cachedIndex.mtimeMs === stat.mtimeMs) return cachedIndex.html;
        const raw = fs.readFileSync(file, 'utf8');
        const tag = '<script src="/__multi/slot.js"></script>';
        const html = /<head([^>]*)>/i.test(raw)
            ? raw.replace(/<head([^>]*)>/i, `<head$1>\n    ${tag}`)
            : `${tag}\n${raw}`;
        cachedIndex = { mtimeMs: stat.mtimeMs, html };
        return html;
    };

    // 백엔드 살아 있나 확인 (겉 화면 점 표시용)
    const apiAlive = () => new Promise((resolve) => {
        const r = http.get({ host: api.hostname, port: apiPort, path: '/health', timeout: 1500 }, (res) => { res.resume(); resolve(res.statusCode < 500); });
        r.on('timeout', () => { r.destroy(); resolve(false); });
        r.on('error', () => resolve(false));
    });

    const readJson = (req) => new Promise((resolve, reject) => {
        let size = 0;
        const chunks = [];
        req.on('data', (c) => {
            size += c.length;
            if (size > 128 * 1024) { reject(new Error('too big')); req.destroy(); }
            else chunks.push(c);
        });
        req.on('end', () => {
            try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); } catch { reject(new Error('invalid json')); }
        });
        req.on('error', reject);
    });

    // 겉 화면·감독 API (multi.localhost)
    async function handleShell(req, res, pathname) {
        if (pathname === '/' || pathname === '/index.html') {
            const html = fs.readFileSync(shellFile, 'utf8').replace(
                '/*__MULTI_CONFIG__*/',
                `window.__MULTI = ${JSON.stringify({ port: actualPort, api: o.apiUrl, max: MAX_SLOTS, cast: Boolean(o.castMode) })};`,
            );
            sendText(res, 200, 'text/html; charset=utf-8', html);
            return;
        }
        if (pathname === '/__director/state' && req.method === 'GET') {
            sendText(res, 200, 'application/json; charset=utf-8', JSON.stringify(getDirectorState()));
            return;
        }
        if (pathname === '/__director/state' && req.method === 'POST') {
            if (!String(req.headers['content-type'] ?? '').startsWith('application/json')) {
                sendText(res, 415, 'application/json', '{"message":"json only"}');
                return;
            }
            try {
                const body = await readJson(req);
                sendText(res, 200, 'application/json; charset=utf-8', JSON.stringify(patchDirectorState(body)));
            } catch {
                sendText(res, 400, 'application/json', '{"message":"bad director state"}');
            }
            return;
        }
        if (pathname === '/__director/control' && req.method === 'POST') {
            if (!String(req.headers['content-type'] ?? '').startsWith('application/json')) {
                sendText(res, 415, 'application/json', '{"message":"json only"}');
                return;
            }
            try {
                const body = await readJson(req);
                if (!body || typeof body.action !== 'string' || !body.action.trim()) {
                    sendText(res, 400, 'application/json', '{"message":"missing action"}');
                    return;
                }
                const next = applyControl(body.action.trim(), body.value);
                sendText(res, 200, 'application/json; charset=utf-8', JSON.stringify({ ok: true, state: next }));
            } catch {
                sendText(res, 400, 'application/json', '{"message":"bad control payload"}');
            }
            return;
        }
        if (pathname === '/__director/events' && req.method === 'GET') {
            res.writeHead(200, {
                'Content-Type': 'text/event-stream; charset=utf-8',
                'Cache-Control': 'no-cache',
                Connection: 'keep-alive',
            });
            res.write(`data: ${JSON.stringify(getDirectorState())}\n\n`);
            sseClients.add(res);
            req.on('close', () => sseClients.delete(res));
            return;
        }
        if (pathname === '/__director/frames' && req.method === 'GET') {
            res.writeHead(200, {
                'Content-Type': 'text/event-stream; charset=utf-8',
                'Cache-Control': 'no-cache',
                Connection: 'keep-alive',
            });
            if (latestFrameB64) res.write(`data: ${latestFrameB64}\n\n`);
            frameClients.add(res);
            req.on('close', () => frameClients.delete(res));
            return;
        }
        if (pathname === '/__api/health') {
            sendText(res, 200, 'application/json; charset=utf-8', JSON.stringify({
                api: o.apiUrl,
                apiAlive: await apiAlive(),
                desktopBuild: fs.existsSync(path.join(desktopBuild, 'index.html')),
            }));
            return;
        }
        sendText(res, 404, 'text/plain; charset=utf-8', '없음');
    }

    // 칸 화면 (p<n>.multi.localhost): 백엔드 경로면 넘기고, 아니면 순수 PC 빌드본만 서빙
    function handleSlot(req, res, pathname, slotNo) {
        if (pathname === '/__multi/slot.js') {
            sendFile(req, res, { file: slotScript, stat: fs.statSync(slotScript) }, 'no-cache');
            return;
        }
        if (firstSegment(pathname) === 'socket.io' && cutSlots.has(slotNo)) {
            sendText(res, 502, 'application/json; charset=utf-8', '{"message":"네트워크 차단"}');
            return;
        }
        if (API_PREFIXES.has(firstSegment(pathname))) { proxyHttp(req, res, slotNo, firstSegment(pathname) === 'socket.io'); return; }
        if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, { Allow: 'GET, HEAD' }); res.end(); return; }
        if (!fs.existsSync(path.join(desktopBuild, 'index.html'))) {
            sendText(res, 503, 'text/plain; charset=utf-8', 'PC 화면 빌드본이 없음');
            return;
        }
        const found = fileUnder(desktopBuild, pathname) ?? fileUnder(publicDir, pathname);
        if (found && path.basename(found.file) !== 'index.html') {
            const immutable = pathname.startsWith('/assets/') && (!publicDir || !found.file.startsWith(publicDir + path.sep));
            sendFile(req, res, found, immutable ? 'public, max-age=31536000, immutable' : 'no-cache');
            return;
        }
        const ext = path.extname(pathname);
        if (ext && ext !== '.html') { sendText(res, 404, 'text/plain; charset=utf-8', '없음'); return; }
        sendText(res, 200, 'text/html; charset=utf-8', slotIndex(), { 'Cache-Control': 'no-cache' });
    }

    function proxyHttp(req, res, slotNo, trackSocketIo = false) {
        let untrack = null;
        req.on('error', () => {});
        res.on('error', () => {});
        const up = http.request({ host: api.hostname, port: apiPort, method: req.method, path: req.url, headers: forwardHeaders(req, api, actualPort), agent }, (upRes) => {
            res.writeHead(upRes.statusCode, upRes.statusMessage, slotCookies(upRes.rawHeaders));
            upRes.pipe(res);
            upRes.on('error', () => res.destroy());
        });
        if (trackSocketIo && slotNo) {
            untrack = trackSlotConn(slotNo, { destroy: () => { up.destroy(); res.destroy(); req.destroy(); } });
            res.once('close', untrack);
            res.once('finish', untrack);
        }
        up.on('error', () => {
            untrack?.();
            if (res.headersSent) { res.destroy(); return; }
            sendText(res, 502, 'application/json; charset=utf-8', JSON.stringify({ message: `백엔드(${o.apiUrl})에 못 붙음` }));
        });
        req.pipe(up);
    }

    // 웹소켓 넘기기: 칸 주소 Origin만 빼고 TCP 그대로 이어 줌
    function proxyUpgrade(req, socket, head, slotNo) {
        socket.on('error', () => {});
        if (cutSlots.has(slotNo)) {
            socket.destroy();
            return;
        }
        slotSocketSeqs.set(slotNo, (slotSocketSeqs.get(slotNo) || 0) + 1);
        const up = net.connect(apiPort, api.hostname);
        const untrack = trackSlotConn(slotNo, { destroy: () => { up.destroy(); socket.destroy(); } });
        up.once('connect', () => {
            const headers = forwardHeaders(req, api, actualPort);
            const lines = [`${req.method} ${req.url} HTTP/${req.httpVersion}`, ...Object.entries(headers).flatMap(([k, v]) => (Array.isArray(v) ? v : [v]).map((x) => `${k}: ${x}`))];
            up.write(`${lines.join('\r\n')}\r\n\r\n`);
            if (head?.length) up.write(head);
            up.pipe(socket);
            socket.pipe(up);
        });
        up.on('error', () => { untrack(); socket.destroy(); });
        up.on('close', () => { untrack(); socket.destroy(); });
        socket.on('close', () => { untrack(); up.destroy(); });
    }

    const hostOf = (req) => String(req.headers.host ?? '').toLowerCase().replace(/:\d+$/, '');

    const handler = async (req, res) => {
        let pathname;
        try { pathname = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400); res.end(); return; }
        const host = hostOf(req);
        const slot = SLOT_HOST.exec(host);
        try {
            if (slot) {
                const n = Number(slot[1]);
                if (n < 1 || n > MAX_SLOTS) { sendText(res, 404, 'text/plain; charset=utf-8', '칸 번호는 1~10'); return; }
                handleSlot(req, res, pathname, n);
                return;
            }
            if (host === SHELL_HOST || host === 'localhost' || host === '127.0.0.1' || host === '[::1]') {
                await handleShell(req, res, pathname);
                return;
            }
            res.writeHead(302, { Location: `http://${SHELL_HOST}:${actualPort}/` });
            res.end();
        } catch (error) {
            log(`요청 처리 오류 ${req.method} ${host}${pathname}: ${error.message}`);
            if (!res.headersSent) sendText(res, 500, 'text/plain; charset=utf-8', '도구 서버 오류');
            else res.destroy();
        }
    };

    const servers = [];
    const listen = (bindHost, port) => new Promise((resolve, reject) => {
        const server = http.createServer(handler);
        server.on('upgrade', (req, socket, head) => {
            const slot = SLOT_HOST.exec(hostOf(req));
            const pathname = String(req.url ?? '').split('?')[0];
            const slotNo = slot ? Number(slot[1]) : 0;
            if (slotNo >= 1 && slotNo <= MAX_SLOTS && firstSegment(pathname) === 'socket.io') proxyUpgrade(req, socket, head, slotNo);
            else socket.destroy();
        });
        server.requestTimeout = 0;
        server.headersTimeout = 30_000;
        server.once('error', reject);
        server.listen(port, bindHost, () => {
            servers.push(server);
            const addr = server.address();
            if (addr && typeof addr === 'object') actualPort = addr.port;
            resolve();
        });
    });

    return listen('127.0.0.1', actualPort)
        .then(() => listen('::1', actualPort).catch((error) => { if (error.code !== 'EADDRNOTAVAIL' && error.code !== 'EAFNOSUPPORT') throw error; }))
        .then(() => ({
            shellUrl: `http://${SHELL_HOST}:${actualPort}/`,
            slotUrl: (n) => `http://p${n}.${SHELL_HOST}:${actualPort}`,
            getDirectorState,
            patchDirectorState,
            pushStreamFrame,
            onControl,
            cutSlotNetwork,
            restoreSlotNetwork,
            slotSocketSeq,
            close: () => {
                cutSlots.clear();
                for (let n = 1; n <= MAX_SLOTS; n += 1) {
                    const set = slotConns.get(n);
                    if (set) for (const conn of [...set]) { try { conn.destroy(); } catch { /* 이미 닫힘 */ } }
                }
                slotConns.clear();
                for (const client of sseClients) {
                    try { client.end(); } catch { /* 이미 닫힘 */ }
                }
                sseClients.clear();
                for (const client of frameClients) {
                    try { client.end(); } catch { /* 이미 닫힘 */ }
                }
                frameClients.clear();
                return Promise.all(servers.map((s) => new Promise((done) => { s.closeAllConnections?.(); s.close(() => done()); }))).then(() => agent.destroy());
            },
        }));
}

module.exports = { startServer, defaultDirectorState, cleanDirectorState, API_PREFIXES, SHELL_HOST, MAX_SLOTS };
