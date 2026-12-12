'use strict';

// 우리 배너 시험 (시험 DB) — 관리자가 올린 배너가 로그인한 사람 목록·그림 주소로 나옴, 꺼짐·기간 밖·지운 배너는 그림 주소를 직접 쳐도 404, 속인 파일·모르는 칸·30개 넘음 거절
// 목록 A18-B-314~320 (docs/게임_의도_2026-11-15/시험목록/A18-설정-배포-광고.md), 돌리기: with-lock.sh testdb, 시험_도우미.md 3-3
const TEST_DB_URL = process.env.F01_TEST_DATABASE_URL;
// 모델이 읽는 주소를 시험 DB로 (값 없으면 닿지 않는 곳 → 건너뜀), 꼭 models require보다 먼저
process.env.DATABASE_URL = TEST_DB_URL || 'mysql://blocked:blocked@127.0.0.1:1/blocked_test_db';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const http = require('node:http');
const express = require('express');
const cookieParser = require('cookie-parser');

const H = require('./a14-ops-helpers');
const { listenOnFetchablePort } = require('../helpers/fetchablePort');
const { generateToken } = require('../../utils/auth/credentials');
const { MAX_BANNERS } = require('../../admin/services/adBanners/manage');

const { db } = H;
const ctx = H.useAdminFile();
const HOUR = 60 * 60 * 1000;
const TINY_PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

// 사용자 쪽 서버 (index.js 순서: 보안 헤더 → 쿠키 → /ads)
let playerServer = null;
let playerBase = '';
let playerCookie = null;
test.before(async () => {
    if (!TEST_DB_URL) return;
    const { notFoundHandler, globalErrorHandler } = require('../../middlewares/errorHandler.middleware');
    const app = express();
    app.use(require('../../middlewares/securityHeaders.middleware').securityHeaders);
    app.use(cookieParser());
    app.use('/ads', require('../../routes/ad.routes'));
    app.use(notFoundHandler);
    app.use(globalErrorHandler);
    playerServer = http.createServer(app);
    ({ url: playerBase } = await listenOnFetchablePort(playerServer));
});
// 로그인한 플레이어 하나 (살아 있는 세션 줄 + 그 세션 토큰), 첫 시험 안에서 한 번 만듦
// before 훅끼리 서로 안 기다려서 훅에서 만들면 useAdminFile의 DB 비우기에 지워짐
const loggedInCookie = async () => {
    if (playerCookie) return playerCookie;
    const player = await H.createPlayer('adp');
    const sessionId = crypto.randomUUID();
    await db.UserSession.create({ id: sessionId, user_id: player.uuid, ip_address: '127.0.0.1', is_online: true });
    playerCookie = `accessToken=${generateToken({ uuid: player.uuid, role: 'USER', sessionId }, { expiresIn: '1h' })}`;
    return playerCookie;
};
test.after(async () => {
    if (playerServer) await new Promise((resolve) => playerServer.close(resolve));
});
// 시험마다 표를 비움 (배너 수 상한·목록 순서가 앞 시험에 안 묶이게)
test.beforeEach(async () => {
    if (TEST_DB_URL) await db.AdBanner.destroy({ where: {} });
});

const admin = (method, path, body) => ctx.app.agent.request(method, `/admin-api/ad-banners${path}`, { body });
const upload = (overrides = {}) => admin('POST', '', { title: '겨울 행사', imageBase64: TINY_PNG, ...overrides });
const playerGet = async (path, cookie) => fetch(`${playerBase}${path}`, { headers: { cookie: cookie ?? await loggedInCookie() } });
const liveList = async () => (await (await playerGet('/ads/banners')).json()).banners;
const imageStatus = async (id) => (await playerGet(`/ads/banners/${id}/image`)).status;

test('A18-B-314 관리자 올리기 → 로그인한 사람 목록에 id·이름·링크·그림 주소만(만든 관리자 없음), 그림 주소 → 같은 바이트·Content-Type image/png·nosniff', async (t) => {
    if (H.noDb(t)) return;
    const made = await upload({ linkUrl: 'https://example.com/event' });
    assert.equal(made.status, 201, `${made.body?.code}`);
    assert.equal(made.body.banner.imageType, 'image/png');
    const [banner] = await liveList();
    assert.deepEqual(Object.keys(banner).sort(), ['id', 'imageUrl', 'linkUrl', 'title']);
    assert.equal(banner.linkUrl, 'https://example.com/event');
    assert.doesNotMatch(JSON.stringify(banner), new RegExp(ctx.app.admin.id));
    const res = await playerGet(banner.imageUrl);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('content-type'), 'image/png');
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.deepEqual(Buffer.from(await res.arrayBuffer()), Buffer.from(TINY_PNG, 'base64'));
});

test('A18-B-315 png 이름표를 단 svg 글(화면이 imageType을 보내도) → 400, 표 줄 0, 기록 0', async (t) => {
    if (H.noDb(t)) return;
    const before = (await H.myAudits(ctx.app.admin, { action: 'AD_BANNER_CREATE' })).length;
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>').toString('base64');
    const res = await upload({ imageBase64: svg });
    H.assertInvalid(res, 'image', 'INVALID_AD_BANNER');
    const typed = await upload({ imageType: 'image/png' });
    H.assertInvalid(typed, 'imageType');
    assert.equal(await db.AdBanner.count(), 0);
    assert.equal((await H.myAudits(ctx.app.admin, { action: 'AD_BANNER_CREATE' })).length, before);
});

test('A18-B-316 끈 배너 → 목록에서 빠지고 그림 주소를 직접 쳐도 404, 다시 켜면 둘 다 돌아옴', async (t) => {
    if (H.noDb(t)) return;
    const { id } = (await upload()).body.banner;
    assert.equal((await admin('PATCH', `/${id}`, { isActive: false })).status, 200);
    assert.deepEqual(await liveList(), []);
    assert.equal(await imageStatus(id), 404);
    assert.equal((await admin('PATCH', `/${id}`, { isActive: true })).status, 200);
    assert.equal((await liveList()).length, 1);
    assert.equal(await imageStatus(id), 200);
});

test('A18-B-317 시작 전 배너·끝난 배너 → 목록에 없고 그림 404, 관리자 목록엔 둘 다 있고 isLive false', async (t) => {
    if (H.noDb(t)) return;
    const now = Date.now();
    const later = (await upload({ startsAt: new Date(now + HOUR).toISOString() })).body.banner;
    const ended = (await upload({ startsAt: new Date(now - 2 * HOUR).toISOString(), endsAt: new Date(now - HOUR).toISOString() })).body.banner;
    assert.deepEqual(await liveList(), []);
    assert.equal(await imageStatus(later.id), 404);
    assert.equal(await imageStatus(ended.id), 404);
    const { items } = (await admin('GET', '')).body;
    assert.deepEqual(items.map((item) => [item.id, item.isLive]).sort(), [[later.id, false], [ended.id, false]].sort());
    // 관리자 미리보기는 기간 밖도 봄
    assert.equal((await admin('GET', `/${ended.id}/image`)).status, 200);
});

test('A18-B-318 지운 배너 → 목록·그림 404, 다시 지우기·켜기 → 404, 기록 AD_BANNER_DELETE 전 값에 그림 바이트 없음', async (t) => {
    if (H.noDb(t)) return;
    const { id } = (await upload()).body.banner;
    assert.equal((await admin('DELETE', `/${id}`)).status, 200);
    assert.equal(await imageStatus(id), 404);
    assert.equal((await admin('DELETE', `/${id}`)).status, 404);
    assert.equal((await admin('PATCH', `/${id}`, { isActive: true })).status, 404);
    const [row] = await H.myAudits(ctx.app.admin, { action: 'AD_BANNER_DELETE', targetId: id });
    assert.equal(row.before_value.title, '겨울 행사');
    assert.equal(JSON.stringify(row).includes(TINY_PNG.slice(0, 24)), false, '기록에 그림 base64가 들어감');
});

test(`A18-B-319 배너 ${MAX_BANNERS}개 → ${MAX_BANNERS + 1}번째 409 AD_BANNER_LIMIT, 하나 지우면 다시 됨`, async (t) => {
    if (H.noDb(t)) return;
    let last = null;
    for (let i = 0; i < MAX_BANNERS; i += 1) last = await upload({ title: `배너 ${i}` });
    assert.equal(last.status, 201);
    const over = await upload({ title: '넘침' });
    assert.equal(over.status, 409);
    assert.equal(over.body.code, 'AD_BANNER_LIMIT');
    assert.equal(await db.AdBanner.count(), MAX_BANNERS);
    assert.equal((await admin('DELETE', `/${last.body.banner.id}`)).status, 200);
    assert.equal((await upload({ title: '다시' })).status, 201);
});

test('A18-B-320 배너 번호 아닌 것(0·-1·1e3·아주 큰 수·글자) → 관리자 400·사용자 그림 404, 사용자 목록 → 다른 사람 세션 끊김이면 401', async (t) => {
    if (H.noDb(t)) return;
    for (const id of ['0', '-1', '1e3', '99999999999', 'abc']) {
        assert.equal((await admin('PATCH', `/${id}`, { isActive: true })).status, 400, id);
        assert.equal(await imageStatus(id), 404, id);
    }
    // 끊긴 세션 토큰 (서명은 맞음)
    const stale = generateToken({ uuid: crypto.randomUUID(), role: 'USER', sessionId: crypto.randomUUID() }, { expiresIn: '1h' });
    assert.equal((await playerGet('/ads/banners', `accessToken=${stale}`)).status, 401);
});
