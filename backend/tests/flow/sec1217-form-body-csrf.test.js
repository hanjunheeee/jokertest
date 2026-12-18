'use strict';

// 보안 조사 2026-12-17 M4 시험: 남의 사이트 폼(urlencoded·text/plain)으로 로그인시키기(로그인 CSRF) 막힘 — API는 JSON 본문만 읽음
// 진짜 앞단(본문 검사)+/auth 라우터, 가짜 저장소 (돌리기: node --env-file=.env.test --test tests/flow/sec1217-form-body-csrf.test.js)
process.env.DATABASE_URL = 'mysql://blocked:blocked@127.0.0.1:1/blocked_test_db';
if (!process.env.JWT_SECRET) process.env.JWT_SECRET = 'sec1217-form-csrf-test-only-signing-value';

const test = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcrypt');

const { startAuthServer, send, json } = require('../audit-2026-11-09/securityHttp');

const EMAIL = 'sec1217-attacker@example.com';
const PASSWORD = 'sec1217-attacker-pass-1';

// 공격자 계정 하나 (로그인 되는 계정)
const addUser = async (store) => {
    store.data.users.push({
        uuid: 'sec1217-attacker', email: EMAIL, nickname: '공격자', role: 'USER', status: 'ACTIVE',
        has_local_password: true, password_hash: await bcrypt.hash(PASSWORD, 4), failed_login_count: 0, locked_until: null,
    });
};

// 로그인 쿠키(값 있는 accessToken·refreshToken)가 실렸는지
const tokenCookies = (res) => res.headers.getSetCookie().filter((c) => /^(accessToken|refreshToken)=[^;]/.test(c));

test('SEC1217-M4-1 폼 본문(urlencoded)으로 맞는 이메일·비번 로그인 → 로그인 안 됨(4xx), 로그인 쿠키 없음', async (t) => {
    const { base, store } = await startAuthServer(t);
    await addUser(store);
    const raw = new URLSearchParams({ email: EMAIL, password: PASSWORD }).toString();
    const res = await send(base, 'POST', '/auth/login', { raw, headers: { 'content-type': 'application/x-www-form-urlencoded', origin: 'https://evil.example' } });
    const body = await json(res);
    assert.ok(body.status >= 400 && body.status < 500, `상태 ${body.status} ${body.text}`);
    assert.deepEqual(tokenCookies(res), [], '남의 사이트 폼으로 로그인 쿠키가 나감');
});

test('SEC1217-M4-2 text/plain 폼 본문 로그인 → 로그인 안 됨(4xx), 로그인 쿠키 없음', async (t) => {
    const { base, store } = await startAuthServer(t);
    await addUser(store);
    const raw = JSON.stringify({ email: EMAIL, password: PASSWORD });
    const res = await send(base, 'POST', '/auth/login', { raw, headers: { 'content-type': 'text/plain' } });
    const body = await json(res);
    assert.ok(body.status >= 400 && body.status < 500, `상태 ${body.status} ${body.text}`);
    assert.deepEqual(tokenCookies(res), []);
});

test('SEC1217-M4-3 JSON 본문 로그인은 그대로 200 + accessToken 쿠키 (화면 동작 그대로)', async (t) => {
    const { base, store } = await startAuthServer(t);
    await addUser(store);
    const res = await send(base, 'POST', '/auth/login', { body: { email: EMAIL, password: PASSWORD } });
    assert.equal(res.status, 200, await res.clone().text());
    assert.ok(tokenCookies(res).some((c) => c.startsWith('accessToken=')), '로그인 쿠키 없음');
});

test('SEC1217-M4-4 본문 없는 POST(로그아웃처럼)·폼 본문 가입도 500 안 남', async (t) => {
    const { base } = await startAuthServer(t);
    const logout = await send(base, 'POST', '/auth/logout');
    assert.ok(logout.status < 500, `로그아웃 ${logout.status}`);
    const raw = new URLSearchParams({ email: 'x@example.com', password: 'abc12345' }).toString();
    const signup = await send(base, 'POST', '/auth/signup', { raw, headers: { 'content-type': 'application/x-www-form-urlencoded' } });
    assert.ok(signup.status >= 400 && signup.status < 500, `가입 ${signup.status}`);
});
