'use strict';

// 채팅 기록 넣기 흐름 시험: 진짜 채팅 처리기(낮·재판·죽은 사람·밤 직업·대기방)·이모티콘 처리기로 보내면 채팅 기록 줄이 채널·판·방 맞게 모이는지, 거절된 채팅은 안 모이는지, 기록이 터져도 채팅은 가는지 (가짜 소켓·가짜 io, DB 없음)
// 목록 A06-B-150~161 (159~161 이모티콘), 돌리기: node --env-file=.env.test --test tests/flow/a06-chat-log-capture.test.js
// 모인 줄을 DB에 넣는 것은 tests/unit/a06-chat-log-writer.test.js·tests/db/a06-chat-logs.integration.test.js
const test = require('node:test');
const assert = require('node:assert/strict');

// gameFixtures가 맨 위에서 DB 주소를 닿지 않는 곳으로 막음 (꼭 socket/gameSession보다 먼저)
const gf = require('../audit-2026-11-09/gameFixtures');
const gs = require('../../socket/gameSession');
const { makeWorld, flush } = require('./a01b-world');
const chatBuffer = require('../../services/ops/chatBuffer');
const bannedWords = require('../../services/ops/bannedWords');
const chatLogWriter = require('../../services/ops/chatLogWriter');

const T = gs.__testables;

// 시험마다 모인 줄·금지어 처음으로
function clean(t) {
    chatLogWriter.__resetForTests();
    t.after(() => {
        chatLogWriter.__resetForTests();
        chatBuffer.__resetForTests();
        bannedWords.__setWordsForTests([]);
    });
}
const queued = () => chatLogWriter.__peekForTests().queued;

// 밤에 죽은 것과 같은 모양으로 만듦 (판 참여는 그대로)
const kill = (session, uuid) => {
    const p = session.players.get(uuid);
    p.alive = false;
    p.deathReason = 'ASSASSINATION';
};

// 판 차리기: 직업 고정(randomFn 0) + 원하는 단계 + 가짜 소켓 세상
function table(t, { id, n = 5, phase = 'DAY', roleCounts }) {
    clean(t);
    gf.resetCore();
    const session = gf.startGame({ id, n, roleCounts });
    gf.toDay(session);
    if (phase === 'TRIBUNAL') gf.toTribunal(session, gf.nonJokers(session)[0]);
    if (phase === 'NIGHT') gf.toNight(session);
    const world = gf.socketWorld(gs, session);
    t.after(() => gf.resetCore());
    return { session, world };
}

const say = (world, session, uuid, text) => gf.call(
    T.handleSubmitGameChatMessage, world.io, world.sock(uuid), uuid, { gameId: session.id, text },
);
const sayRole = (world, session, uuid, text) => gf.call(
    T.handleSubmitJokerChatMessage, world.io, world.sock(uuid), uuid, { gameId: session.id, text },
);

test('A06-B-150 낮 채팅 한 줄 → 판 기록 한 줄: 판 id·방 id·DAY·몇 일째·단계·받은 메시지 id·보낸 사람·닉네임·원문·보낸 시각', async (t) => {
    const { session, world } = table(t, { id: 'a06l-150' });
    const a = gf.nonJokers(session)[0];
    assert.equal((await say(world, session, a, '안녕')).ok, true);
    const [got] = world.received(a, 'day_chat_message_received');
    const rows = queued();
    assert.equal(rows.length, 1);
    assert.deepEqual({ ...rows[0], sent_at: rows[0].sent_at.getTime() }, {
        scope: 'GAME', room_id: 'a06l-150', room_code: null, game_id: session.id, channel: 'DAY',
        day_index: got.payload.dayIndex, phase: session.phase, message_id: got.payload.messageId,
        sender_uuid: a, nickname: session.players.get(a).nickname, text: '안녕', sent_at: got.payload.sentAt, server_id: null,
    });
});

test('A06-B-151 재판 중 채팅 → 단계 TRIBUNAL·채널 DAY / 죽은 사람 채팅 → 채널 DEAD', async (t) => {
    const { session, world } = table(t, { id: 'a06l-151', n: 6, phase: 'TRIBUNAL' });
    const [juror, dead] = gf.nonJokers(session).slice(1);
    kill(session, dead);
    assert.equal((await say(world, session, juror, '유죄 같아요')).ok, true);
    assert.equal((await say(world, session, dead, '나는 죽었어')).ok, true);
    assert.deepEqual(queued().map((row) => [row.channel, row.phase, row.sender_uuid, row.text]), [
        ['DAY', 'TRIBUNAL', juror, '유죄 같아요'],
        ['DEAD', 'TRIBUNAL', dead, '나는 죽었어'],
    ]);
});

test('A06-B-152 밤 같은 직업 채팅(광대·의사) → 채널 = 직업, 메시지 id = 받은 사람이 본 id, 단계 NIGHT', async (t) => {
    const { session, world } = table(t, { id: 'a06l-152', n: 10, phase: 'NIGHT', roleCounts: { JOKER: 2, DOCTOR: 2, GUARD: 2, WITCH_HUNTER: 2 } });
    const joker = gf.firstOf(session, 'JOKER');
    const doctor = gf.firstOf(session, 'DOCTOR');
    assert.equal((await sayRole(world, session, joker, '누구 죽일까')).ok, true);
    assert.equal((await sayRole(world, session, doctor, '누구 살릴까')).ok, true);
    const [jokerSeen] = world.received(joker, 'joker_chat_message');
    const rows = queued();
    assert.deepEqual(rows.map((row) => [row.channel, row.phase, row.game_id, row.sender_uuid]), [
        ['JOKER', 'NIGHT', session.id, joker],
        ['DOCTOR', 'NIGHT', session.id, doctor],
    ]);
    assert.equal(rows[0].message_id, jokerSeen.payload.messageId);
    assert.equal(rows[0].nickname, session.players.get(joker).nickname, '직업 채널 닉네임은 판 명단에서');
});

test('A06-B-153 금지어: 받는 사람은 가린 글, 기록은 원문', async (t) => {
    const { session, world } = table(t, { id: 'a06l-153' });
    bannedWords.__setWordsForTests(['바보']);
    const a = gf.nonJokers(session)[0];
    assert.equal((await say(world, session, a, '너 바보야')).ok, true);
    const [got] = world.received(a, 'day_chat_message_received');
    assert.notEqual(got.payload.text, '너 바보야');
    assert.equal(queued()[0].text, '너 바보야');
});

test('A06-B-154 거절된 채팅은 안 모임: 0.5초 안 두 번째 말 · 밤에 귀족 직업 채팅 · 판에 없는 사람', async (t) => {
    const { session, world } = table(t, { id: 'a06l-154', n: 5, phase: 'NIGHT' });
    const joker = gf.firstOf(session, 'JOKER');
    const citizen = gf.firstOf(session, 'CITIZEN');
    assert.equal((await sayRole(world, session, joker, '첫 말')).ok, true);
    assert.equal((await sayRole(world, session, joker, '바로 또')).ok, false);
    assert.equal((await sayRole(world, session, citizen, '귀족은 못 함')).ok, false);
    assert.equal((await gf.call(T.handleSubmitGameChatMessage, world.io, world.sock(joker), 'a06l-stranger', { gameId: session.id, text: '남' })).ok, false);
    assert.deepEqual(queued().map((row) => row.text), ['첫 말']);
});

test('A06-B-155 기록 넣기가 던져도 낮 채팅은 답 ok·받는 사람 그대로, 신고 증거 보관도 그대로', async (t) => {
    const { session, world } = table(t, { id: 'a06l-155', n: 5 });
    t.mock.method(chatLogWriter, 'enqueueChatLog', () => { throw new Error('시험: 기록 터짐 흉내'); });
    const a = gf.nonJokers(session)[0];
    assert.equal((await say(world, session, a, '터져도 감')).ok, true);
    for (const uuid of session.players.keys()) {
        assert.equal(world.received(uuid, 'day_chat_message_received').length, 1, uuid);
    }
    assert.equal(chatBuffer.getGameChatMessages(session.id).length, 1);
});

// ── 대기방 ──

const ROOM_SEND = 'submit_room_chat_message';
async function room(t, prefix, n = 3) {
    clean(t);
    const w = makeWorld(t);
    const [host, ...guests] = w.names(prefix, n);
    const r = await w.openRoom({ host, guests, maxPlayers: 6 });
    return { w, r };
}
async function roomSay(w, uuid, roomId, text) {
    const reply = await w.sendLater(uuid, ROOM_SEND, { roomId, text });
    await flush();
    return reply;
}

test('A06-B-156 대기방 채팅 → 대기방 기록 한 줄: ROOM·방 id·방 코드·메시지 id·명단 닉네임·원문(앞뒤 공백 뺀 것), 판 칸은 빈 값', async (t) => {
    const { w, r } = await room(t, 'a06l156');
    const reply = await roomSay(w, r.host, r.roomId, '  안녕하세요  ');
    assert.equal(reply.ok, true);
    const rows = queued();
    assert.equal(rows.length, 1);
    assert.deepEqual({ ...rows[0], sent_at: rows[0].sent_at.getTime() }, {
        scope: 'ROOM', room_id: r.roomId, room_code: r.roomCode, game_id: null, channel: 'ROOM', day_index: null, phase: null,
        message_id: reply.message.messageId, sender_uuid: r.host, nickname: reply.message.nickname, text: '안녕하세요',
        sent_at: reply.message.sentAt, server_id: null,
    });
});

test('A06-B-157 대기방 금지어: 받는 사람은 가린 글, 기록은 원문 / 방에 없는 사람 말은 안 모임', async (t) => {
    const { w, r } = await room(t, 'a06l157', 2);
    bannedWords.__setWordsForTests(['바보']);
    const reply = await roomSay(w, r.host, r.roomId, '바보야');
    assert.equal(reply.ok, true);
    assert.notEqual(reply.message.text, '바보야');
    w.connect('a06l157-lonely');
    assert.equal((await roomSay(w, 'a06l157-lonely', r.roomId, '밖에서 말')).ok, false);
    assert.deepEqual(queued().map((row) => row.text), ['바보야']);
});

test('A06-B-158 대기방: 기록 넣기가 던져도 답 ok·방 사람 모두 받음', async (t) => {
    const { w, r } = await room(t, 'a06l158');
    t.mock.method(chatLogWriter, 'enqueueChatLog', () => { throw new Error('시험: 기록 터짐 흉내'); });
    const reply = await roomSay(w, r.host, r.roomId, '그래도 감');
    assert.equal(reply.ok, true);
    for (const uuid of r.uuids) assert.equal(w.received(uuid, 'room_chat_message_received').length, 1, uuid);
});

// ── 이모티콘 (사용자 결정 2026-12-17: 사람이 보낸 것은 모두 기록) ──

// 판 시작 때 붙이는 이모티콘 팔레트와 같은 모양 (가진 것 = 팔레트 둘)
const attachPalettes = (session) => {
    session.emojiPaletteByUuid = new Map(
        [...session.players.keys()].map((uuid) => [uuid, { slots: ['emo-smile', 'emo-cry'], owned: ['emo-smile', 'emo-cry'] }]),
    );
    session.emojiRateLimit = new Map();
};
const sendEmoji = (world, session, uuid, itemId) => gf.call(
    T.handleSendEmoji, world.io, world.sock(uuid), uuid, { gameId: session.id, itemId },
);

test('A06-B-159 낮 이모티콘 → 판 기록 한 줄: 채널 EMOJI·글 칸 = 이모티콘 id·판 id·방 id·몇 일째·단계 DAY·닉네임·보낸 시각 = 답 시각', async (t) => {
    const { session, world } = table(t, { id: 'a06l-159' });
    attachPalettes(session);
    const a = gf.nonJokers(session)[0];
    const reply = await sendEmoji(world, session, a, 'emo-cry');
    assert.equal(reply.ok, true);
    const rows = queued();
    assert.equal(rows.length, 1);
    const { message_id: messageId, ...rest } = rows[0];
    assert.match(messageId, /^[0-9a-f-]{36}$/);
    assert.deepEqual({ ...rest, sent_at: rest.sent_at.getTime() }, {
        scope: 'GAME', room_id: 'a06l-159', room_code: null, game_id: session.id, channel: 'EMOJI',
        day_index: session.dayIndex, phase: 'DAY', sender_uuid: a, nickname: session.players.get(a).nickname,
        text: 'emo-cry', sent_at: reply.sentAt, server_id: null,
    });
});

test('A06-B-160 거절된 이모티콘은 안 모임: 1초 안 두 번째 · 팔레트 밖 · 죽은 사람 · 판에 없는 사람 / 두 번 보내면 메시지 id가 다른 두 줄', async (t) => {
    const { session, world } = table(t, { id: 'a06l-160', n: 6 });
    attachPalettes(session);
    const [a, b, dead] = gf.nonJokers(session);
    kill(session, dead);
    assert.equal((await sendEmoji(world, session, a, 'emo-smile')).ok, true);
    assert.equal((await sendEmoji(world, session, a, 'emo-cry')).code, 'RATE_LIMITED');
    assert.equal((await sendEmoji(world, session, b, 'emo-out')).code, 'NOT_OWNED');
    assert.equal((await sendEmoji(world, session, dead, 'emo-smile')).code, 'PLAYER_NOT_ALIVE');
    assert.equal((await gf.call(T.handleSendEmoji, world.io, world.sock(a), 'a06l-stranger', { gameId: session.id, itemId: 'emo-smile' })).ok, false);
    assert.equal((await sendEmoji(world, session, b, 'emo-smile')).ok, true);
    const rows = queued();
    assert.deepEqual(rows.map((row) => [row.channel, row.sender_uuid, row.text]), [['EMOJI', a, 'emo-smile'], ['EMOJI', b, 'emo-smile']]);
    assert.notEqual(rows[0].message_id, rows[1].message_id);
});

test('A06-B-161 이모티콘: 기록 넣기가 던져도 답 ok·판 전원 말풍선 그대로', async (t) => {
    const { session, world } = table(t, { id: 'a06l-161', n: 5 });
    attachPalettes(session);
    t.mock.method(chatLogWriter, 'enqueueChatLog', () => { throw new Error('시험: 기록 터짐 흉내'); });
    const a = gf.nonJokers(session)[0];
    assert.equal((await sendEmoji(world, session, a, 'emo-smile')).ok, true);
    for (const uuid of session.players.keys()) assert.equal(world.received(uuid, 'emoji_shown').length, 1, uuid);
});
