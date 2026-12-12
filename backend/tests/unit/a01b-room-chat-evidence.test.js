'use strict';

// 관리자 신고 상세 증거 모양 시험: 대기방 신고 줄의 reported 표시가 관리자 화면 답까지 감, 예전 판 증거(표시 없음)는 false
// 번호 A01-B-825~, 돌리기: node --env-file=.env.test --test tests/unit/a01b-room-chat-evidence.test.js
const test = require('node:test');
const assert = require('node:assert/strict');

const { toEvidence } = require('../../admin/services/reports/list');

test('A01-B-825 대기방 증거(JSON 글자로 옴) → 시각순, 신고한 줄만 reported true, 메시지 id 같은 다른 칸은 안 내보냄', () => {
    const stored = [
        { at: '2026-12-12T03:00:02.000Z', channel: 'ROOM', messageId: 'm2', senderUuid: 'u2', nickname: '닉2', text: '나쁜 말', reported: true },
        { at: '2026-12-12T03:00:01.000Z', channel: 'ROOM', messageId: 'm1', senderUuid: 'u1', nickname: '닉1', text: '안녕', reported: false },
    ];
    const evidence = toEvidence({ messages: JSON.stringify(stored), saved_at: '2026-12-12T03:01:00.000Z' });
    assert.deepEqual(evidence.messages, [
        { at: '2026-12-12T03:00:01.000Z', channel: 'ROOM', senderUuid: 'u1', nickname: '닉1', text: '안녕', reported: false },
        { at: '2026-12-12T03:00:02.000Z', channel: 'ROOM', senderUuid: 'u2', nickname: '닉2', text: '나쁜 말', reported: true },
    ]);
});

test('A01-B-826 판 증거(reported 칸 없음)·reported가 글자 "true" → false', () => {
    const evidence = toEvidence({ messages: [
        { at: '2026-12-12T03:00:01.000Z', channel: 'DAY', senderUuid: 'u1', text: 'a' },
        { at: '2026-12-12T03:00:02.000Z', channel: 'ROOM', senderUuid: 'u1', text: 'b', reported: 'true' },
    ], saved_at: null });
    assert.deepEqual(evidence.messages.map((m) => m.reported), [false, false]);
});
