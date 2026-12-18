'use strict';

// 보안 조사 2026-12-17 M6 시험: 비번 바꾸기·이메일 바꾸기가 끝나면 이미 보낸 비번 재설정 링크(안 쓴 토큰)를 폐기함
// 가짜 저장소 (돌리기: node --env-file=.env.test --test tests/flow/sec1217-reset-link-revoke.test.js)
if (!process.env.SIGNUP_EMAIL_HMAC_SECRET) process.env.SIGNUP_EMAIL_HMAC_SECRET = 'sec1217-reset-revoke-test-only-hmac';

const test = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcrypt');

const { useAuthStore } = require('../audit-2026-11-09/authFakes');
const authService = require('../../services/auth/account');
const passwordModule = require('../../services/auth/account/password');
const emailChangeService = require('../../services/auth/emailChange');
const resetTokenRepository = require('../../repositories/auth/passwordResetToken');

const PASSWORD = 'sec1217-right-pass-9';

// 계정 하나 + 그 사람 안 쓴 재설정 토큰 하나 + 남의 토큰 하나
const setup = async (t, uuid) => {
    const store = useAuthStore(t);
    store.data.users.push({
        uuid, email: `${uuid}@example.com`, nickname: '탐정', role: 'USER', status: 'ACTIVE',
        has_local_password: true, password_hash: await bcrypt.hash(PASSWORD, 4), failed_login_count: 0, locked_until: null,
    });
    const mine = { id: 'reset-mine', user_id: uuid, token_hash: 'h-mine', used: false, revoked_at: null, created_at: new Date() };
    const others = { id: 'reset-other', user_id: 'someone-else', token_hash: 'h-other', used: false, revoked_at: null, created_at: new Date() };
    store.data.resetTokens.push(mine, others);
    passwordModule.__resetWrongPasswordAttemptsForTests();
    return { store, mine, others };
};

test('SEC1217-M6-1 비번 바꾸기 성공 → 내 안 쓴 재설정 토큰 폐기, 남의 토큰 그대로', async (t) => {
    const uuid = 'sec1217-m6-pw';
    const { mine, others } = await setup(t, uuid);
    const out = await authService.changePassword({ uuid, currentPassword: PASSWORD, newPassword: 'NewPass-1234' });
    assert.equal(out.ok, true);
    assert.notEqual(mine.revoked_at, null, '옛 재설정 링크가 살아 있음');
    assert.equal(others.revoked_at, null);
});

test('SEC1217-M6-2 비번 바꾸기 틀림 → 토큰 그대로 (실패면 안 건드림)', async (t) => {
    const uuid = 'sec1217-m6-pw-wrong';
    const { mine } = await setup(t, uuid);
    const out = await authService.changePassword({ uuid, currentPassword: 'wrong-pass-1', newPassword: 'NewPass-1234' });
    assert.equal(out.ok, false);
    assert.equal(mine.revoked_at, null);
});

test('SEC1217-M6-3 이메일 바꾸기 확인 성공 → 내 안 쓴 재설정 토큰 폐기, 남의 토큰 그대로', async (t) => {
    const uuid = 'sec1217-m6-em';
    const { store, mine, others } = await setup(t, uuid);
    const outbox = [];
    const mailAdapter = { sendMail: async (mail) => { outbox.push(mail); return { ok: true }; } };
    const newEmail = 'sec1217-m6-new@example.com';
    await emailChangeService.requestEmailChangeCode({ uuid, newEmail, currentPassword: PASSWORD }, { mailAdapter });
    const code = outbox.find((m) => m.template === 'EMAIL_CHANGE_CODE').params.code;
    assert.equal(mine.revoked_at, null, '번호 보내기만으로 폐기됨');
    const out = await emailChangeService.confirmEmailChange({ uuid, newEmail, code }, { mailAdapter });
    assert.equal(out.ok, true);
    assert.equal(store.data.users[0].email, newEmail);
    assert.notEqual(mine.revoked_at, null, '옛 재설정 링크가 살아 있음');
    assert.equal(others.revoked_at, null);
});

// 토큰 폐기가 처음 한 번 데드락으로 밀려남 (비번 재설정 확정이 토큰 → 계정 차례로 잠가 반대 차례와 부딪힌 경우 흉내)
// 가짜 저장소가 시험 끝에 원래 함수로 되돌림
const deadlockOnce = () => {
    const fake = resetTokenRepository.revokeOpenTokens;
    let calls = 0;
    resetTokenRepository.revokeOpenTokens = async (...args) => {
        calls += 1;
        if (calls === 1) throw Object.assign(new Error('Deadlock found'), { name: 'SequelizeDeadlockError', original: { code: 'ER_LOCK_DEADLOCK' } });
        return fake(...args);
    };
    return () => calls;
};

test('SEC1217-M6-4 비번 바꾸기 중 데드락 한 번 → 처음부터 다시 해서 성공 (500 아님), 토큰 폐기', async (t) => {
    const uuid = 'sec1217-m6-pw-deadlock';
    const { store, mine } = await setup(t, uuid);
    const calls = deadlockOnce();
    const out = await authService.changePassword({ uuid, currentPassword: PASSWORD, newPassword: 'NewPass-1234' });
    assert.equal(out.ok, true);
    assert.equal(calls(), 2);
    assert.notEqual(mine.revoked_at, null);
    assert.equal(await bcrypt.compare('NewPass-1234', store.data.users[0].password_hash), true);
});

test('SEC1217-M6-5 이메일 바꾸기 확인 중 데드락 한 번 → 처음부터 다시 해서 성공 (500 아님), 토큰 폐기', async (t) => {
    const uuid = 'sec1217-m6-em-deadlock';
    const { store, mine } = await setup(t, uuid);
    const outbox = [];
    const mailAdapter = { sendMail: async (mail) => { outbox.push(mail); return { ok: true }; } };
    const newEmail = 'sec1217-m6-deadlock@example.com';
    await emailChangeService.requestEmailChangeCode({ uuid, newEmail, currentPassword: PASSWORD }, { mailAdapter });
    const code = outbox.find((m) => m.template === 'EMAIL_CHANGE_CODE').params.code;
    const calls = deadlockOnce();
    const out = await emailChangeService.confirmEmailChange({ uuid, newEmail, code }, { mailAdapter });
    assert.equal(out.ok, true);
    assert.equal(calls(), 2);
    assert.equal(store.data.users[0].email, newEmail);
    assert.notEqual(mine.revoked_at, null);
});
