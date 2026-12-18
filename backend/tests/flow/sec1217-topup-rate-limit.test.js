'use strict';

// 보안 조사 2026-12-17 L7 시험: 충전 주문 만들기·승인 확인에 한 사람 1분 10번 제한 (쿠폰과 같은 수준), 다른 사람은 안 막힘
// 진짜 경로 + 가짜 DB·결제사 (돌리기: node --env-file=.env.test --test tests/flow/sec1217-topup-rate-limit.test.js)
const test = require('node:test');
const assert = require('node:assert/strict');

const w = require('./a12-request-world');

const PRODUCTS = [w.topupProductRow({ product_id: 'dia-100', version: 3 })];

const setup = async (t) => {
    const base = await w.startApp(t);
    w.topupDb(t, { products: PRODUCTS });
    w.fakeToss(t);
    return base;
};

test('SEC1217-L7-1 주문 만들기 한 사람 10번 → 201, 11번째 429 RATE_LIMITED, 다른 사람은 201', async (t) => {
    const base = await setup(t);
    const cookie = w.login(w.uid('sec1217-topup-a'));
    for (let i = 1; i <= 10; i += 1) {
        const res = await w.call(base, 'POST', '/economy/topup/orders', { cookie, body: { productId: 'dia-100', version: 3 } });
        assert.equal(res.status, 201, `${i}번째 ${JSON.stringify(res.body)}`);
    }
    const eleventh = await w.call(base, 'POST', '/economy/topup/orders', { cookie, body: { productId: 'dia-100', version: 3 } });
    assert.equal(eleventh.status, 429);
    assert.equal(eleventh.body.code, 'RATE_LIMITED');
    const other = await w.call(base, 'POST', '/economy/topup/orders', { cookie: w.login(w.uid('sec1217-topup-b')), body: { productId: 'dia-100', version: 3 } });
    assert.equal(other.status, 201);
});

test('SEC1217-L7-2 승인 확인 한 사람 10번 → 429 아님, 11번째 429 RATE_LIMITED', async (t) => {
    const base = await setup(t);
    const cookie = w.login(w.uid('sec1217-topup-c'));
    const body = { paymentKey: 'pk_test_x', amount: 1100 };
    for (let i = 1; i <= 10; i += 1) {
        const res = await w.call(base, 'POST', '/economy/topup/orders/no-such-order/confirm', { cookie, body });
        assert.notEqual(res.status, 429, `${i}번째`);
    }
    const eleventh = await w.call(base, 'POST', '/economy/topup/orders/no-such-order/confirm', { cookie, body });
    assert.equal(eleventh.status, 429);
    assert.equal(eleventh.body.code, 'RATE_LIMITED');
});
