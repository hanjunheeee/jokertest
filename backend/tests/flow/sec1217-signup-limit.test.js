'use strict';

// 보안 조사 2026-12-17 M3 시험: 가입(POST /auth/signup)에 ip 횟수 제한 + 가짜 증명은 bcrypt 전에 거절
// 가짜 저장소·메모리 메일, 진짜 /auth 라우터 (돌리기: node --env-file=.env.test --test tests/flow/sec1217-signup-limit.test.js)
if (!process.env.JWT_SECRET) process.env.JWT_SECRET = 'sec1217-signup-test-only-signing-value';

const test = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcrypt');

const { startAuthServer, send, json } = require('../audit-2026-11-09/securityHttp');
const { swap } = require('../audit-2026-11-09/authFakes');

// 믿는 프록시가 붙인 ip 머리말
const from = (ip) => ({ 'x-forwarded-for': ip });

// 규칙에 맞는 가입 값 (증명·이메일만 바꿔 씀)
const signupBody = (email, signupProof, nickname = '탐정손님') => ({
    email,
    password: 'TestOnly-Pass-1',
    passwordConfirm: 'TestOnly-Pass-1',
    nickname,
    birthDate: '1995-05-05',
    signupProof,
});

// bcrypt.hash 부른 수 세기 (진짜 해시는 그대로 돌림)
const countHashes = (t) => {
    const counter = { n: 0 };
    const original = bcrypt.hash;
    swap(t, bcrypt, 'hash', (...args) => { counter.n += 1; return original.apply(bcrypt, args); });
    return counter;
};

// 인증번호 받기 → 확인 → 증명
const proofFor = async (base, mail, email, ip) => {
    const sent = await send(base, 'POST', '/auth/signup/email-code', { body: { email }, headers: from(ip) });
    assert.equal(sent.status, 200, await sent.text());
    const code = mail.outbox.at(-1).params.code;
    const verified = await json(await send(base, 'POST', '/auth/signup/email-code/verify', { body: { email, code }, headers: from(ip) }));
    assert.equal(verified.status, 200, JSON.stringify(verified.body));
    return verified.body.signupProof;
};

test('SEC1217-M3-1 가짜 증명 가입 → 401 SIGNUP_PROOF_INVALID, bcrypt 안 돎, 계정 안 생김', async (t) => {
    const { base, store } = await startAuthServer(t);
    const hashes = countHashes(t);
    const res = await json(await send(base, 'POST', '/auth/signup', { body: signupBody('sec1217-fake@example.com', 'x'), headers: from('198.51.100.31') }));
    assert.equal(res.status, 401, JSON.stringify(res.body));
    assert.equal(res.body.code, 'SIGNUP_PROOF_INVALID');
    assert.equal(hashes.n, 0, 'bcrypt가 돎');
    assert.equal(store.data.users.length, 0);
});

test('SEC1217-M3-2 인증 받은 진짜 증명 가입 → 200, 계정 1개 (정상 가입 그대로)', async (t) => {
    const { base, store, mail } = await startAuthServer(t);
    const email = 'sec1217-real@example.com';
    const proof = await proofFor(base, mail, email, '198.51.100.32');
    const res = await json(await send(base, 'POST', '/auth/signup', { body: signupBody(email, proof), headers: from('198.51.100.32') }));
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(store.data.users.length, 1);
});

test('SEC1217-M3-3 같은 ip 가입 10분 60번까지 → 61번째 429 (소셜 가입과 같은 수준)', async (t) => {
    const { base } = await startAuthServer(t);
    const hashes = countHashes(t);
    for (let i = 1; i <= 60; i += 1) {
        const res = await send(base, 'POST', '/auth/signup', { body: signupBody(`sec1217-n${i}@example.com`, 'x'), headers: from('198.51.100.33') });
        assert.equal(res.status, 401, `${i}번째`);
        await res.arrayBuffer();
    }
    const last = await json(await send(base, 'POST', '/auth/signup', { body: signupBody('sec1217-n61@example.com', 'x'), headers: from('198.51.100.33') }));
    assert.equal(last.status, 429, JSON.stringify(last.body));
    assert.equal(hashes.n, 0);
    // 다른 ip는 안 막힘
    const other = await send(base, 'POST', '/auth/signup', { body: signupBody('sec1217-other@example.com', 'x'), headers: from('198.51.100.34') });
    assert.equal(other.status, 401);
});

test('SEC1217-M3-4 증명은 맞지만 그새 다른 가입이 써 버림 → 트랜잭션 안 확인이 다시 거절 (미리 보기만 믿지 않음)', async (t) => {
    const { base, store, mail } = await startAuthServer(t);
    const email = 'sec1217-race@example.com';
    const proof = await proofFor(base, mail, email, '198.51.100.35');
    // 미리 보기는 통과한 뒤 트랜잭션 잠가 읽기 직전에 다른 가입이 증명을 써 버린 상황
    store.hooks['before:lockByEmail'] = async () => {
        for (const row of store.data.verifications) row.proof_consumed_at = new Date();
    };
    const res = await json(await send(base, 'POST', '/auth/signup', { body: signupBody(email, proof), headers: from('198.51.100.35') }));
    assert.equal(res.status, 401, JSON.stringify(res.body));
    assert.equal(store.data.users.length, 0);
});
