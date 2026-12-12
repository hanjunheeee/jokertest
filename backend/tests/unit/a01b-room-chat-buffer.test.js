'use strict';

// 대기방 채팅 메모리 보관 순수 시험: 방 수 상한이 판 증거를 안 밀어냄, 지움 못 받은 방은 3시간 조용하면 버림
// 번호 A01-B-820~, 돌리기: node --env-file=.env.test --test tests/unit/a01b-room-chat-buffer.test.js
const test = require('node:test');
const assert = require('node:assert/strict');

const chatBuffer = require('../../services/ops/chatBuffer');

const T0 = Date.UTC(2026, 11, 12, 3, 0, 0);
const at = (ms) => ({ now: () => T0 + ms });
const HOUR = 60 * 60_000;

const putRoom = (roomId, messageId, ms = 0) => chatBuffer.recordRoomChatMessage(
    roomId,
    { messageId, senderUuid: 'u-1', nickname: '닉1', text: `${roomId} 말`, sentAt: T0 + ms },
    at(ms),
);

test.beforeEach(() => chatBuffer.__resetForTests());
test.after(() => chatBuffer.__resetForTests());

test('A01-B-820 판 보관 1개 + 대기방 (방 상한+1)개 → 판 줄 그대로, 가장 먼저 연 방만 버림', () => {
    chatBuffer.recordGameChatMessage('g-live', { channel: 'DAY', senderUuid: 'u-1', text: '판 증거', sentAt: T0 }, at(0));
    for (let i = 0; i <= chatBuffer.MAX_ROOMS; i += 1) putRoom(`r-${i}`, `m-${i}`);
    assert.equal(chatBuffer.getGameChatMessages('g-live', at(0)).length, 1);
    assert.deepEqual(chatBuffer.getRoomChatMessages('r-0', at(0)), []);
    assert.equal(chatBuffer.getRoomChatMessages(`r-${chatBuffer.MAX_ROOMS}`, at(0)).length, 1);
});

test('A01-B-821 메시지 id 없거나 방 id 비면 안 넣음 (신고가 집을 수 없는 줄 막기)', () => {
    assert.equal(chatBuffer.recordRoomChatMessage('r-1', { senderUuid: 'u-1', text: 'x', sentAt: T0 }, at(0)), false);
    assert.equal(chatBuffer.recordRoomChatMessage('', { messageId: 'm-1', senderUuid: 'u-1', text: 'x', sentAt: T0 }, at(0)), false);
    assert.deepEqual(chatBuffer.getRoomChatMessages('r-1', at(0)), []);
});

test('A01-B-822 지움 못 받은 방: 마지막 말 뒤 2시간 59분엔 남고 3시간이면 버림', () => {
    putRoom('r-quiet', 'm-1');
    assert.equal(chatBuffer.getRoomChatMessages('r-quiet', at(3 * HOUR - 60_000)).length, 1);
    assert.deepEqual(chatBuffer.getRoomChatMessages('r-quiet', at(3 * HOUR)), []);
});
