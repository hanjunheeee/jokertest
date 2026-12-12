'use strict';

// 우리 배너 요청 시험 (DB 없음) — 로그인 없이 배너 목록·그림 401, 가장 큰 올바른 올리기가 요청 본문 상한 안에 들어감, 아주 큰 요청은 413 뒤에도 서버 그대로
// 목록 A18-B-067~068 (docs/게임_의도_2026-11-15/시험목록/A18-설정-배포-광고.md), 앱 모양은 index.js 순서 그대로(보안 헤더 → 본문 검사 → 쿠키 → 경로)
// 모델이 DB에 안 붙게 닿지 않는 주소로 (꼭 다른 require보다 먼저)
process.env.DATABASE_URL = 'mysql://blocked:blocked@127.0.0.1:1/blocked_test_db';

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const express = require('express');
const cookieParser = require('cookie-parser');

const { gateEnv } = require('./a14-gate-helpers');
const { listenOnFetchablePort } = require('../helpers/fetchablePort');
const { MAX_IMAGE_BYTES } = require('../../admin/services/adBanners/manage');

let server = null;
let base = '';
let restoreEnv = null;
test.before(async () => {
    restoreEnv = gateEnv();
    const { notFoundHandler, globalErrorHandler } = require('../../middlewares/errorHandler.middleware');
    const app = express();
    app.use(require('../../middlewares/securityHeaders.middleware').securityHeaders);
    for (const middleware of require('../../middlewares/bodyGuard.middleware').bodyGuards()) app.use(middleware);
    app.use(cookieParser());
    app.use('/ads', require('../../routes/ad.routes'));
    app.use('/admin-api', require('../../admin'));
    app.use(notFoundHandler);
    app.use(globalErrorHandler);
    server = http.createServer(app);
    ({ url: base } = await listenOnFetchablePort(server));
});
test.after(async () => {
    if (server) await new Promise((resolve) => server.close(resolve));
    if (restoreEnv) restoreEnv();
    await require('../../models').sequelize.close();
});

test('A18-B-067 로그인 없이·지어낸 토큰으로 배너 목록·그림 주소 → 401, 그림이 안 나감', async () => {
    const forged = 'eyJhbGciOiJIUzI1NiJ9.eyJ1dWlkIjoieCIsInNlc3Npb25JZCI6InkifQ.bad-signature';
    for (const path of ['/ads/banners', '/ads/banners/1/image']) {
        for (const headers of [{}, { cookie: `accessToken=${forged}` }]) {
            const res = await fetch(`${base}${path}`, { headers });
            assert.equal(res.status, 401, `${path} ${JSON.stringify(headers)}`);
            assert.match(res.headers.get('content-type') ?? '', /^application\/json/);
        }
    }
});

test('A18-B-068 가장 큰 올바른 배너(64KB 그림·40자 이름·500자 링크·기간)는 본문 상한 100kb 안 → 관리자 문까지 감(401), 300KB 요청 → 413 PAYLOAD_TOO_LARGE, 그 뒤 요청도 받음', async () => {
    const image = Buffer.alloc(MAX_IMAGE_BYTES, 0xff).toString('base64');
    const biggest = JSON.stringify({
        title: '가'.repeat(40),
        imageBase64: image,
        linkUrl: `https://example.com/${'a'.repeat(480)}`,
        startsAt: '2026-12-12T00:00:00.000Z',
        endsAt: '2026-12-31T00:00:00.000Z',
    });
    assert.ok(Buffer.byteLength(biggest) < 100 * 1024, `가장 큰 올리기 ${Buffer.byteLength(biggest)}바이트`);
    const post = (body) => fetch(`${base}/admin-api/ad-banners`, { method: 'POST', headers: { 'content-type': 'application/json' }, body });

    const fits = await post(biggest);
    assert.equal(fits.status, 401);
    assert.equal((await fits.json()).code, 'ADMIN_LOGIN_REQUIRED');

    const huge = await post(JSON.stringify({ title: '큼', imageBase64: 'A'.repeat(300 * 1024) }));
    assert.equal(huge.status, 413);
    assert.equal((await huge.json()).code, 'PAYLOAD_TOO_LARGE');

    assert.equal((await fetch(`${base}/ads/banners`)).status, 401, '큰 요청 뒤에도 서버가 답함');
});
