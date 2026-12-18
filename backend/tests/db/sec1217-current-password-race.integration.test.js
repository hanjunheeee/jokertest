'use strict';

// 보안 조사 2026-12-17 M5·M6 진짜 DB 시험: 계정 행 잠금(MySQL FOR UPDATE) 아래에서 현재 비번 동시 20번 → 맞혀 보기 5번만 + 비번 바꾸면 재설정 토큰 폐기
// 돌리기: node --env-file=.env.test --env-file=.env.testdb --test tests/db/sec1217-current-password-race.integration.test.js
const h = require('./a11b-harness');

const test = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcrypt');

const db = require('../../models');
const authService = require('../../services/auth/account');
const passwordModule = require('../../services/auth/account/password');
const withdrawModule = require('../../services/auth/account/withdraw');

const { noDb } = h;

test.before(h.prepareDb);
test.after(h.closeDb);

// bcrypt.compare 부른 수 (= 현재 비번을 맞혀 본 수)
const countCompares = (t) => {
    const counter = { n: 0 };
    const original = bcrypt.compare;
    bcrypt.compare = (...args) => { counter.n += 1; return original.apply(bcrypt, args); };
    t.after(() => { bcrypt.compare = original; });
    return counter;
};

const resetCounters = (t) => {
    passwordModule.__resetWrongPasswordAttemptsForTests();
    withdrawModule.__resetWithdrawAttemptsForTests();
    t.after(() => {
        passwordModule.__resetWrongPasswordAttemptsForTests();
        withdrawModule.__resetWithdrawAttemptsForTests();
    });
};

test('SEC1217-M5-DB-1 비번 바꾸기 틀린 현재 비번 20개 동시 (진짜 행 잠금) → 비교 5번, 비번 그대로', async (t) => {
    if (noDb(t)) return;
    resetCounters(t);
    const user = await h.createLocalUser({ prefix: 'secmfive' });
    const before = await h.hashOf(user.uuid);
    const compares = countCompares(t);
    const results = await Promise.all(Array.from({ length: 20 }, (_, i) => authService.changePassword({
        uuid: user.uuid, currentPassword: `Wrong-${i}-pass`, newPassword: 'Changed-2026',
    })));
    assert.equal(compares.n, 5, '맞혀 본 수');
    assert.equal(results.filter((r) => r.locked).length, 15);
    assert.equal(await h.hashOf(user.uuid), before);
});

test('SEC1217-M5-DB-2 탈퇴 틀린 비번 20개 동시 (진짜 행 잠금) → 비교 5번, 나머지 WITHDRAW_LOCKED', async (t) => {
    if (noDb(t)) return;
    resetCounters(t);
    const user = await h.createLocalUser({ prefix: 'secmwd' });
    const compares = countCompares(t);
    const results = await Promise.all(Array.from({ length: 20 }, (_, i) => authService.withdrawAccount({ uuid: user.uuid, password: `Wrong-${i}-pass` })
        .then(() => 'OK', (error) => error.code)));
    assert.equal(compares.n, 5, '맞혀 본 수');
    assert.equal(results.filter((code) => code === 'WITHDRAW_LOCKED').length, 15);
});

test('SEC1217-M6-DB-1 재설정 메일 받은 뒤 비번 바꾸기 → 그 토큰 폐기(revoked_at), 옛 링크 못 씀', async (t) => {
    if (noDb(t)) return;
    resetCounters(t);
    const user = await h.createLocalUser({ prefix: 'secmsix' });
    await db.PasswordResetToken.create({
        user_id: user.uuid, token_hash: `sec1217-${user.uuid}`.padEnd(64, '0').slice(0, 64),
        expired_at: new Date(Date.now() + 30 * 60 * 1000), used: false,
    });
    const out = await authService.changePassword({ uuid: user.uuid, currentPassword: user.password, newPassword: 'Changed-2026' });
    assert.equal(out.ok, true);
    const open = await db.PasswordResetToken.count({ where: { user_id: user.uuid, used: false, revoked_at: null } });
    assert.equal(open, 0, '옛 재설정 링크가 살아 있음');
});
