'use strict';

// 보안 조사 2026-12-17 M2 시험: 운영에선 게임 계정 지급 통로(POST /economy/admin/grant)가 기본으로 닫힘
// 운영 + 켬 값(ECONOMY_ADMIN_GRANT_ENABLED=1) 있을 때만 열림, 개발·시험은 그대로 (돌리기: node --env-file=.env.test --test tests/flow/sec1217-admin-grant-prod.test.js)
const test = require('node:test');
const assert = require('node:assert/strict');

const w = require('./a12-request-world');

// 서버 + 받는 사람 하나 (있는 계정), 보내는 사람은 ADMIN
const setup = async (t) => {
    const base = await w.startApp(t);
    const target = w.uid('sec1217-grant-target');
    const { db } = w.economyDb(t, { knownUsers: new Set([target]) });
    const cookie = w.login(w.uid('sec1217-grant-admin'), { role: 'ADMIN' });
    const grant = (body) => w.call(base, 'POST', '/economy/admin/grant', { cookie, body });
    return { db, target, grant };
};

// 보상 표에 있는 사유 (골드 1000)
const body = (target, extra = {}) => ({ userId: target, reason: 'EVENT_COMPENSATION_GOLD', referenceEventId: `grant-${target}`, ...extra });

test('SEC1217-M2-1 운영 + 켬 값 없음 → ADMIN 이어도 403 ECONOMY_ADMIN_GRANT_DISABLED, 지갑·장부 그대로', async (t) => {
    w.withEnv(t, { NODE_ENV: 'production', ECONOMY_ADMIN_GRANT_ENABLED: undefined });
    const c = await setup(t);
    const before = w.economyState(c.db);
    const res = await c.grant(body(c.target));
    assert.equal(res.status, 403, JSON.stringify(res.body));
    assert.equal(res.body.code, 'ECONOMY_ADMIN_GRANT_DISABLED');
    assert.equal(w.economyState(c.db), before);
});

test('SEC1217-M2-2 운영 + 켬 값이 1 아님(true·0) → 403', async (t) => {
    for (const value of ['true', '0', ' ']) {
        await t.test(`값 ${JSON.stringify(value)}`, async (tt) => {
            w.withEnv(tt, { NODE_ENV: 'production', ECONOMY_ADMIN_GRANT_ENABLED: value });
            const c = await setup(tt);
            const res = await c.grant(body(c.target));
            assert.equal(res.status, 403, JSON.stringify(res.body));
            assert.equal(res.body.code, 'ECONOMY_ADMIN_GRANT_DISABLED');
        });
    }
});

test('SEC1217-M2-3 운영 + ECONOMY_ADMIN_GRANT_ENABLED=1 → ADMIN 지급 201', async (t) => {
    w.withEnv(t, { NODE_ENV: 'production', ECONOMY_ADMIN_GRANT_ENABLED: '1' });
    const c = await setup(t);
    const res = await c.grant(body(c.target));
    assert.equal(res.status, 201, JSON.stringify(res.body));
});

test('SEC1217-M2-4 개발 + 켬 값 없음 → ADMIN 지급 201 (개발·시험 동작 그대로)', async (t) => {
    w.withEnv(t, { NODE_ENV: 'development', ECONOMY_ADMIN_GRANT_ENABLED: undefined });
    const c = await setup(t);
    const res = await c.grant(body(c.target));
    assert.equal(res.status, 201, JSON.stringify(res.body));
});

test('SEC1217-M2-5 운영 + 켬 값 없음 → 일반 계정은 지금처럼 403 ECONOMY_ADMIN_ONLY (권한 확인이 먼저)', async (t) => {
    w.withEnv(t, { NODE_ENV: 'production', ECONOMY_ADMIN_GRANT_ENABLED: undefined });
    const base = await w.startApp(t);
    const target = w.uid('sec1217-grant-target');
    w.economyDb(t, { knownUsers: new Set([target]) });
    const cookie = w.login(w.uid('sec1217-grant-user'), { role: 'USER' });
    const res = await w.call(base, 'POST', '/economy/admin/grant', { cookie, body: body(target) });
    assert.equal(res.status, 403);
    assert.equal(res.body.code, 'ECONOMY_ADMIN_ONLY');
});

test('SEC1217-M2-6 참조 id 151자 → 400 INVALID_GRANT_REQUEST (DB 칸 150자 넘으면 500 대신)', async (t) => {
    const c = await setup(t);
    const before = w.economyState(c.db);
    const res = await c.grant(body(c.target, { referenceEventId: 'r'.repeat(151) }));
    assert.equal(res.status, 400, JSON.stringify(res.body));
    assert.equal(res.body.code, 'INVALID_GRANT_REQUEST');
    assert.equal(w.economyState(c.db), before);
});
