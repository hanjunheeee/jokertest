'use strict';

// 보안 조사 2026-12-17 L4 시험: 구글·디스코드 로그인 시작(GET /auth/google·/auth/discord) 같은 ip 10분 60번, 61번째 429 + oauth_states 줄 안 늘어남
// 가짜 저장소 (돌리기: node --env-file=.env.test --test tests/flow/sec1217-social-start-limit.test.js)
if (!process.env.JWT_SECRET) process.env.JWT_SECRET = 'sec1217-social-start-test-only-signing-value';

const test = require('node:test');
const assert = require('node:assert/strict');

const { startAuthServer, send } = require('../audit-2026-11-09/securityHttp');

const from = (ip) => ({ 'x-forwarded-for': ip });
const OAUTH_ENV = {
    GOOGLE_CLIENT_ID: 'sec1217-google-id', GOOGLE_CLIENT_SECRET: 'sec1217-google-secret', GOOGLE_REDIRECT_URI: 'https://api.example.com/auth/google/callback',
    DISCORD_CLIENT_ID: 'sec1217-discord-id', DISCORD_CLIENT_SECRET: 'sec1217-discord-secret', DISCORD_REDIRECT_URI: 'https://api.example.com/auth/discord/callback',
};

for (const provider of ['google', 'discord']) {
    test(`SEC1217-L4 /auth/${provider} 같은 ip 60번 → 429 아님, 61번째 429, state 줄 60개에서 멈춤, 다른 ip는 안 막힘`, async (t) => {
        const { base, store } = await startAuthServer(t, OAUTH_ENV);
        for (let i = 1; i <= 60; i += 1) {
            const res = await send(base, 'GET', `/auth/${provider}`, { headers: from('198.51.100.41') });
            assert.notEqual(res.status, 429, `${i}번째`);
            await res.arrayBuffer();
        }
        const statesBefore = store.data.states.length;
        const last = await send(base, 'GET', `/auth/${provider}`, { headers: from('198.51.100.41') });
        assert.equal(last.status, 429);
        assert.equal(store.data.states.length, statesBefore, '막혔는데 state 줄이 생김');
        const other = await send(base, 'GET', `/auth/${provider}`, { headers: from('198.51.100.42') });
        assert.notEqual(other.status, 429);
    });
}
