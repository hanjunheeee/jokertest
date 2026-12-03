'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { buildPublicVoteReceiptCounts } = require('../../game-core/snapshot/voteReceipts');

test('낮 투표: 대상별 득표 수만 공개', () => {
    const session = {
        phase: 'DAY',
        dayPhase: 'DAY_VOTE',
        dayVotes: new Map([
            ['v1', 'p2'],
            ['v2', 'p2'],
            ['v3', 'p3'],
            ['v4', null],
        ]),
        players: new Map([
            ['v1', { uuid: 'v1', alive: true }],
            ['v2', { uuid: 'v2', alive: true }],
            ['v3', { uuid: 'v3', alive: true }],
            ['v4', { uuid: 'v4', alive: true }],
            ['p2', { uuid: 'p2', alive: true }],
            ['p3', { uuid: 'p3', alive: true }],
        ]),
        tribunal: null,
    };
    // getDayPhase reads from session - need day vote phase on session
    session.dayPhase = 'DAY_VOTE';
    const counts = buildPublicVoteReceiptCounts(session);
    assert.equal(counts.p2, 2);
    assert.equal(counts.p3, 1);
});