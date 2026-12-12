'use strict';

// 쿠폰 이상한 사용 시험: 이상한 코드 글·본문 값 바꿔 치기·정지 계정·ip 하나에 계정 여럿으로 찍기·관리자 보상 값 범위·지갑 꽉 참을 진짜 경로·서비스로 봄
// 목록 docs/게임_의도_2026-11-15/시험목록/A12-상점-결제.md A12-B-401~406 (돌리기: node --env-file=.env.test --test tests/flow/a12-coupon-abuse.test.js)
const test = require('node:test');
const assert = require('node:assert/strict');

const w = require('./a12-request-world');
const { send, json } = require('../audit-2026-11-09/securityHttp');
const userRepository = require('../../repositories/user');
const { createCoupon } = require('../../admin/services/coupons/manage');
const { MAX_BALANCE } = require('../../services/economy/constants');

const WELCOME = { code: 'A12-WELCOME', reward_type: 'GOLD', reward_amount: 100 };

// 쿠폰 요청 하나 (ip는 요청마다 다르게: ip 10분 30번 제한이 시험끼리 안 섞이게, ip 제한 시험만 같은 ip를 줌)
let ipSerial = 0;
const nextIp = () => `10.41.${Math.floor(ipSerial / 250)}.${(ipSerial++ % 250) + 1}`;
const redeemAs = async (base, cookie, body, ip = nextIp()) => json(await send(base, 'POST', '/economy/coupons/redeem', {
    cookie, body, headers: { 'x-forwarded-for': ip },
}));

const setup = async (t) => {
    const base = await w.startApp(t);
    const { db, couponTables } = w.economyDb(t, { coupons: [WELCOME] });
    const goldOf = (uuid) => db._inspect.wallets.get(uuid)?.balance_gold ?? 0;
    const diamondOf = (uuid) => db._inspect.wallets.get(uuid)?.balance_diamond ?? 0;
    return { base, db, couponTables, goldOf, diamondOf };
};

// 코드 칸에 문자열 말고 딴 것·규칙 밖 글 → 서버가 안 터지고 400, 아무것도 안 바뀜
// (소문자·앞뒤 빈칸·3자·41자·한글·배열은 A12-B-232~239가 봄)
const WEIRD_CODES = [
    ['전각 글자', 'Ａ１２－ＷＥＬＣＯＭＥ'],
    ['아주 긴 글(1만 자)', 'A'.repeat(10_000)],
    ['빈 글', ''],
    ['SQL 모양', "A12-WELCOME' OR '1'='1"],
    ['스크립트 모양', '<script>alert(1)</script>'],
    ['가운데 제어·안 보이는 글자', 'A12-WEL\u0000COME​'],
    ['숫자', 12345678],
    ['객체(코드 안에 코드)', { code: 'A12-WELCOME' }],
    ['null', null],
];

test('A12-B-401 코드 칸에 전각·1만 자·빈 글·SQL·스크립트·제어 글자·숫자·객체·null → 전부 400 INVALID_COUPON_CODE, 사용 기록·지갑 그대로', async (t) => {
    const c = await setup(t);
    const me = w.uid('a12-weird');
    const cookie = w.login(me);
    for (const [label, code] of WEIRD_CODES) {
        const res = await redeemAs(c.base, cookie, { code });
        assert.equal(res.status, 400, `${label}: ${JSON.stringify(res.body)}`);
        assert.equal(res.body.code, 'INVALID_COUPON_CODE', label);
    }
    assert.equal(c.couponTables.redemptions.length, 0);
    assert.equal(c.couponTables.couponRows[0].used_count, 0);
    assert.equal(c.goldOf(me), 0);
});

test('A12-B-402 본문에 남의 uuid·보상 종류·금액을 같이 보냄 → 로그인한 나에게만 DB 값(골드 100) 지급, 남은 0', async (t) => {
    const c = await setup(t);
    const me = w.uid('a12-me');
    const other = w.uid('a12-other');
    const res = await redeemAs(c.base, w.login(me), {
        code: 'A12-WELCOME',
        userId: other, uuid: other, user_id: other,
        rewardType: 'DIAMOND', reward_type: 'DIAMOND', currency: 'DIAMOND',
        rewardAmount: 999_999, reward_amount: 999_999, amount: 999_999,
    });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    assert.deepEqual(res.body.reward, { currency: 'GOLD', amount: 100 });
    assert.equal(c.goldOf(me), 100);
    assert.equal(c.diamondOf(me), 0);
    assert.equal(c.goldOf(other), 0);
    assert.deepEqual(c.couponTables.redemptions.map((row) => row.user_id), [me]);
});

test('A12-B-403 정지된 계정(토큰은 살아 있음) → 403 ACCOUNT_BANNED, 사용 기록·지갑 그대로', async (t) => {
    const c = await setup(t);
    const banned = w.uid('a12-banned');
    const cookie = w.login(banned);
    // 정지 줄 하나 (세션 확인 sessionLifecycle은 진짜, 정지 표 읽기만 메모리)
    const realCheck = userRepository.checkActiveBan;
    userRepository.checkActiveBan = async (uuid) => (uuid === banned ? { reason: '시험 정지', is_permanent: true } : null);
    t.after(() => { userRepository.checkActiveBan = realCheck; });

    const res = await redeemAs(c.base, cookie, { code: 'A12-WELCOME' });
    assert.equal(res.status, 403, JSON.stringify(res.body));
    assert.equal(res.body.code, 'ACCOUNT_BANNED');
    assert.equal(c.couponTables.redemptions.length, 0);
    assert.equal(c.goldOf(banned), 0);
});

// 계정 하나는 1분 10번에 막히므로 찍는 사람은 계정을 여럿 씀 → 같은 ip 10분 30번이 막아야 함
test('A12-B-404 같은 ip에서 계정 4개로 틀린 코드 30번 → 31번째는 맞는 코드라도 429·지급 없음, 다른 ip 사람은 그대로 됨', async (t) => {
    const c = await setup(t);
    const ip = '10.42.0.1';
    const accounts = [1, 2, 3, 4].map((n) => w.login(w.uid(`a12-guess${n}`)));
    for (let i = 0; i < 30; i += 1) {
        const res = await redeemAs(c.base, accounts[Math.floor(i / 10)], { code: `GUESS-${String(i).padStart(4, '0')}` }, ip);
        assert.equal(res.status, 404, `${i + 1}번째: ${JSON.stringify(res.body)}`);
    }
    const blocked = await redeemAs(c.base, accounts[3], { code: 'A12-WELCOME' }, ip);
    assert.equal(blocked.status, 429, JSON.stringify(blocked.body));
    assert.equal(blocked.body.message, '쿠폰 입력이 너무 많습니다. 잠시 후 다시 시도해주세요.');
    assert.equal(c.couponTables.redemptions.length, 0);

    const someoneElse = w.uid('a12-other-ip');
    assert.equal((await redeemAs(c.base, w.login(someoneElse), { code: 'A12-WELCOME' }, '10.42.0.2')).status, 201);
    assert.equal(c.goldOf(someoneElse), 100);
});

// 관리자 쿠폰 만들기 값 검사 (DB에 닿기 전에 거절 → DB 자리엔 닿으면 터지는 빈 것)
const BAD_REWARDS = [
    ['음수', -100],
    ['0', 0],
    ['소수', 1.5],
    ['최대 잔액 넘음', MAX_BALANCE + 1],
    ['글자 숫자', '500'],
];

test('A12-B-405 관리자가 보상 음수·0·소수·최대 잔액 넘음·글자 숫자 쿠폰을 만듦 → 400 INVALID_COUPON (칸 rewardAmount), 최대 잔액은 통과', async () => {
    const untouchable = new Proxy({}, { get: (_, key) => { throw new Error(`DB에 닿음: ${String(key)}`); } });
    for (const [label, rewardAmount] of BAD_REWARDS) {
        await assert.rejects(
            createCoupon({ req: { admin: { id: 1 } }, input: { code: 'A12-ADMIN', rewardType: 'GOLD', rewardAmount } }, { db: untouchable }),
            (error) => error.status === 400 && error.code === 'INVALID_COUPON' && error.details?.field === 'rewardAmount',
            label,
        );
    }
    // 경계: 최대 잔액 딱은 값 검사를 지나 DB까지 감 (빈 DB 자리라 거기서 멈춤)
    await assert.rejects(
        createCoupon({ req: { admin: { id: 1 } }, input: { code: 'A12-ADMIN', rewardType: 'GOLD', rewardAmount: MAX_BALANCE } }, { db: untouchable }),
        /DB에 닿음/,
    );
});

// 지급이 막히면 쿠폰만 쓰고 보상은 못 받는 일이 없어야 함 (사용 기록·횟수·장부가 한 트랜잭션)
test('A12-B-406 골드가 최대 잔액이라 지급이 막힘 → 400 BALANCE_LIMIT_EXCEEDED, 사용 기록·used_count·장부 그대로 (나중에 다시 쓸 수 있음)', async (t) => {
    const c = await setup(t);
    const me = w.uid('a12-full');
    w.seedWallet(c.db, me, { gold: MAX_BALANCE });
    const ledgerBefore = c.db._inspect.ledgerEntries.length;

    const res = await redeemAs(c.base, w.login(me), { code: 'A12-WELCOME' });
    assert.equal(res.status, 400, JSON.stringify(res.body));
    assert.equal(res.body.code, 'BALANCE_LIMIT_EXCEEDED');
    assert.equal(c.couponTables.redemptions.length, 0);
    assert.equal(c.couponTables.couponRows[0].used_count, 0);
    assert.equal(c.db._inspect.ledgerEntries.length, ledgerBefore);
    assert.equal(c.goldOf(me), MAX_BALANCE);
});
