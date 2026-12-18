'use strict';

// 보안 조사 2026-12-17 M5 시험: 비번 바꾸기·이메일 바꾸기·탈퇴의 "현재 비번 15분 5번" 제한을 동시 요청으로 못 넘음 + /user/me/password 경로 제한
// 가짜 저장소, 트랜잭션은 한 줄로 세움 (진짜 DB 계정 행 잠금과 같은 꼴) (돌리기: node --env-file=.env.test --test tests/flow/sec1217-current-password-race.test.js)
if (!process.env.JWT_SECRET) process.env.JWT_SECRET = 'sec1217-password-race-test-only-signing-value';
if (!process.env.SIGNUP_EMAIL_HMAC_SECRET) process.env.SIGNUP_EMAIL_HMAC_SECRET = 'sec1217-password-race-test-only-hmac';

const test = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');

const { createAuthStore, installAuthStore, swap } = require('../audit-2026-11-09/authFakes');
const { startRouterServer, send, json } = require('../audit-2026-11-09/securityHttp');
const authService = require('../../services/auth/account');
const passwordModule = require('../../services/auth/account/password');
const withdrawModule = require('../../services/auth/account/withdraw');
const emailChangeService = require('../../services/auth/emailChange');
const sessionLifecycle = require('../../services/auth/sessionLifecycle');

const PASSWORD = 'sec1217-right-pass-9';
const CONCURRENT = 20;

// 트랜잭션을 한 줄로 세운 가짜 저장소 + 계정 하나 (비번 있음)
const setup = async (t, uuid) => {
    const store = createAuthStore();
    const parallel = store.repo.withTransaction;
    let tail = Promise.resolve();
    store.repo.withTransaction = (work) => {
        const run = tail.then(() => parallel(work));
        tail = run.catch(() => {});
        return run;
    };
    installAuthStore(t, store);
    store.data.users.push({
        uuid, email: `${uuid}@example.com`, nickname: '탐정', role: 'USER', status: 'ACTIVE',
        has_local_password: true, password_hash: await bcrypt.hash(PASSWORD, 4), failed_login_count: 0, locked_until: null,
    });
    passwordModule.__resetWrongPasswordAttemptsForTests();
    withdrawModule.__resetWithdrawAttemptsForTests();
    t.after(() => {
        passwordModule.__resetWrongPasswordAttemptsForTests();
        withdrawModule.__resetWithdrawAttemptsForTests();
    });
    return store;
};

// bcrypt.compare 부른 수 세기 (= 현재 비번을 맞혀 본 수)
const countCompares = (t) => {
    const counter = { n: 0 };
    const original = bcrypt.compare;
    swap(t, bcrypt, 'compare', (...args) => { counter.n += 1; return original.apply(bcrypt, args); });
    return counter;
};

// 한꺼번에 n개 → 결과 목록 (던진 것은 오류 코드로)
const burst = (n, call) => Promise.all(Array.from({ length: n }, (_, i) => call(i).then(
    (value) => ({ ok: true, value }),
    (error) => ({ ok: false, code: error?.code, status: error?.status }),
)));

test(`SEC1217-M5-1 비번 바꾸기 틀린 현재 비번 ${CONCURRENT}개 동시 → 비교는 5번만, 나머지는 locked`, async (t) => {
    const uuid = 'sec1217-pw-user';
    await setup(t, uuid);
    const compares = countCompares(t);
    const results = await burst(CONCURRENT, (i) => authService.changePassword({ uuid, currentPassword: `wrong-${i}-pass1`, newPassword: 'NewPass-1234' }));
    assert.equal(compares.n, 5, '맞혀 본 수');
    assert.equal(results.filter((r) => r.ok && r.value.locked).length, CONCURRENT - 5);
});

test('SEC1217-M5-2 비번 바꾸기 4번 틀린 뒤 맞는 비번 → 바뀜 (정상 사용자 안 막힘)', async (t) => {
    const uuid = 'sec1217-pw-ok';
    await setup(t, uuid);
    for (let i = 0; i < 4; i += 1) {
        const out = await authService.changePassword({ uuid, currentPassword: `wrong-${i}-pass1`, newPassword: 'NewPass-1234' });
        assert.equal(out.ok, false);
        assert.notEqual(out.locked, true);
    }
    const out = await authService.changePassword({ uuid, currentPassword: PASSWORD, newPassword: 'NewPass-1234' });
    assert.equal(out.ok, true);
});

test(`SEC1217-M5-3 이메일 바꾸기 틀린 현재 비번 ${CONCURRENT}개 동시 → 비교는 5번만, 나머지 429 EMAIL_CHANGE_LOCKED`, async (t) => {
    const uuid = 'sec1217-em-user';
    await setup(t, uuid);
    const compares = countCompares(t);
    const results = await burst(CONCURRENT, (i) => emailChangeService.requestEmailChangeCode(
        { uuid, newEmail: `sec1217-new-${i}@example.com`, currentPassword: `wrong-${i}-pass1` },
        { mailAdapter: { sendMail: async () => ({ ok: true }) } },
    ));
    assert.equal(compares.n, 5, '맞혀 본 수');
    assert.equal(results.filter((r) => r.code === 'CURRENT_PASSWORD_INVALID').length, 5);
    assert.equal(results.filter((r) => r.code === 'EMAIL_CHANGE_LOCKED').length, CONCURRENT - 5);
});

test(`SEC1217-M5-4 탈퇴 틀린 비번 ${CONCURRENT}개 동시 → 비교는 5번만, 나머지 429 WITHDRAW_LOCKED, 계정 그대로`, async (t) => {
    const uuid = 'sec1217-wd-user';
    const store = await setup(t, uuid);
    const compares = countCompares(t);
    const results = await burst(CONCURRENT, (i) => authService.withdrawAccount({ uuid, password: `wrong-${i}-pass1` }));
    assert.equal(compares.n, 5, '맞혀 본 수');
    assert.equal(results.filter((r) => r.code === 'WITHDRAW_PASSWORD_INVALID').length, 5);
    const locked = results.filter((r) => r.code === 'WITHDRAW_LOCKED');
    assert.equal(locked.length, CONCURRENT - 5);
    assert.ok(locked.every((r) => r.status === 429));
    assert.equal(store.data.users[0].status, 'ACTIVE');
});

// ── 경로 제한: PATCH /user/me/password 한 사람 15분 10번 (탈퇴와 같은 수준) ──

const USER_ROUTES = require.resolve('../../routes/user.routes');
const cookieFor = (uuid) => `accessToken=${jwt.sign({ uuid, role: 'USER', sessionId: `s-${uuid}` }, process.env.JWT_SECRET, { algorithm: 'HS256', expiresIn: 900 })}`;

test('SEC1217-M5-5 PATCH /user/me/password 한 사람 10번째까지 400, 11번째 429 RATE_LIMITED, 다른 사람은 안 막힘', async (t) => {
    swap(t, sessionLifecycle, 'resolveSession', async () => ({ ok: true }));
    swap(t, authService, 'changePassword', async () => ({ ok: false }));
    delete require.cache[USER_ROUTES];
    const base = await startRouterServer(t, [['/user', require(USER_ROUTES)]]);
    const body = { currentPassword: 'wrong-pass-123', newPassword: 'NewPass-1234' };
    const out = [];
    for (let i = 1; i <= 11; i += 1) {
        out.push(await json(await send(base, 'PATCH', '/user/me/password', { cookie: cookieFor('sec1217-route-a'), body, headers: { 'x-forwarded-for': `203.0.113.${i}` } })));
    }
    assert.equal(out[9].status, 400, '10번째가 이미 막힘');
    assert.equal(out[10].status, 429);
    assert.equal(out[10].body.code, 'RATE_LIMITED');
    const other = await send(base, 'PATCH', '/user/me/password', { cookie: cookieFor('sec1217-route-b'), body });
    assert.equal(other.status, 400);
});
