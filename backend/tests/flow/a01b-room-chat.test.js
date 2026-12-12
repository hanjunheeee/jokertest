'use strict';

// 대기방 채팅 흐름 시험 — 같은 방 사람끼리만 주고받기, 화면이 보낸 이름·uuid 안 믿기, 글 검사·도배·금지어, 남의 말 신고(대상은 서버가 정함)·증거·거절 글에 "판" 없음, 방 없어짐·나감·다시 붙음
// 번호 A01-B-801~, 돌리기: node --env-file=.env.test --test tests/flow/a01b-room-chat.test.js
// 신고 DB는 메모리 표(유일 제약 흉내)로 바꿔 끼움, 판단은 services/ops/report.js 진짜 코드
const test = require('node:test');
const assert = require('node:assert/strict');

const { makeWorld, flush } = require('./a01b-world');
const roomChat = require('../../socket/matchmaking/room/chat');
const chatBuffer = require('../../services/ops/chatBuffer');
const bannedWords = require('../../services/ops/bannedWords');

const SEND = 'submit_room_chat_message';
const RECEIVED = 'room_chat_message_received';
const REPORT = 'report_room_chat_message';

// 신고 표 둘 (reports·report_chat_evidence) 메모리판, findOne 뒤 한 틈 쉬어 동시 신고가 앞 검사를 같이 지나가게
function installReportDb(t) {
    const reports = [];
    const evidence = [];
    const sameKey = (row, where) => row.reporter_id === where.reporter_id && row.target_id === where.target_id && row.game_id === where.game_id;
    const db = {
        Report: {
            findOne: async ({ where }) => {
                const found = reports.find((row) => sameKey(row, where)) ?? null;
                await new Promise((resolve) => setImmediate(resolve));
                return found;
            },
            create: async (row) => {
                if (reports.some((other) => sameKey(other, row))) {
                    const error = new Error('Duplicate entry');
                    error.name = 'SequelizeUniqueConstraintError';
                    throw error;
                }
                const saved = { id: reports.length + 1, ...row };
                reports.push(saved);
                return saved;
            },
        },
        ReportChatEvidence: { create: async (row) => { evidence.push(row); return row; } },
    };
    roomChat.__setReportDepsForTests({ db, chatBuffer, now: () => new Date() });
    t.after(() => {
        roomChat.__setReportDepsForTests(null);
        chatBuffer.__resetForTests();
        bannedWords.__setWordsForTests([]);
    });
    return { reports, evidence };
}

// 세상 + 신고 표 + n명 방 (방장 = 첫 사람)
async function setup(t, prefix, n = 3, maxPlayers = 6) {
    const w = makeWorld(t);
    const db = installReportDb(t);
    const [host, ...guests] = w.names(prefix, n);
    const r = await w.openRoom({ host, guests, maxPlayers });
    return { w, db, r };
}

// 답 받는 사건 보내기 (화면처럼 그 사람 지금 소켓으로)
async function ask(w, uuid, event, payload, socket = w.sock(uuid)) {
    const reply = await w.sendLater(uuid, event, payload, { socket });
    await flush();
    return reply;
}
const say = (w, uuid, roomId, text, extra = {}, socket) => ask(w, uuid, SEND, { roomId, text, ...extra }, socket);
const report = (w, uuid, roomId, messageId, extra = {}) => ask(w, uuid, REPORT, { roomId, messageId, reasonCode: 'ABUSE', ...extra });
const heard = (w, uuid, socket) => w.received(uuid, RECEIVED, socket).map((m) => m.text);
const tick = (w) => w.tick(500);

function assertRejected(reply, code) {
    assert.equal(reply?.ok, false, `거절 아님: ${JSON.stringify(reply)}`);
    assert.equal(reply.code, code);
}

test('A01-B-801 같은 방 3명: 방장이 보냄 → 세 사람 모두 같은 메시지 id로 받음, 보낸 사람·닉네임은 서버 명단 것 (화면이 실은 남의 uuid·이름 무시)', async (t) => {
    const { w, r } = await setup(t, 'b801');
    const [host, guest] = r.uuids;
    const reply = await say(w, host, r.roomId, '  안녕하세요  ', { senderUuid: guest, nickname: '운영자', sentAt: 1 });
    assert.equal(reply.ok, true, JSON.stringify(reply));
    assert.equal(reply.message.senderUuid, host);
    assert.equal(reply.message.nickname, `닉-${host}`);
    assert.equal(reply.message.text, '안녕하세요');
    assert.notEqual(reply.message.sentAt, 1);
    for (const uuid of r.uuids) {
        const got = w.received(uuid, RECEIVED);
        assert.equal(got.length, 1, uuid);
        assert.deepEqual(got[0], reply.message);
    }
});

test('A01-B-802 방 둘: 다른 방 말은 안 새고, 남의 방 id로 보내기·방 없는 사람 보내기 → NOT_IN_ROOM, 보관도 안 됨', async (t) => {
    const { w, r } = await setup(t, 'b802a', 2);
    const other = await w.openRoom({ host: 'b802b-0', guests: ['b802b-1'], maxPlayers: 6 });
    w.connect('b802-lonely');
    assert.equal((await say(w, other.host, other.roomId, '우리 방 말')).ok, true);
    for (const uuid of r.uuids) assert.deepEqual(heard(w, uuid), [], `${uuid}가 남의 방 말을 받음`);

    assertRejected(await say(w, other.host, r.roomId, '끼어들기'), 'NOT_IN_ROOM');
    assertRejected(await say(w, 'b802-lonely', r.roomId, '밖에서 말'), 'NOT_IN_ROOM');
    assert.deepEqual(chatBuffer.getRoomChatMessages(r.roomId), []);
    for (const uuid of r.uuids) assert.deepEqual(heard(w, uuid), []);
});

test('A01-B-803 초대 수락 처리 중(명단엔 들어감)인 사람: 보내기 → ADMISSION_PENDING, 그동안 방 말 못 받음 → 확정 뒤엔 받음', async (t) => {
    const { w, r } = await setup(t, 'b803', 2);
    w.connect('b803-friend');
    const inviteId = await w.invite(r.host, 'b803-friend');
    const gate = w.gates.pause('published');
    const answer = w.sendLater('b803-friend', 'accept_game_invite', { inviteId });
    await gate.reached;
    assertRejected(await say(w, 'b803-friend', r.roomId, '먼저 말하기'), 'ADMISSION_PENDING');
    assert.equal((await say(w, r.host, r.roomId, '확정 전 말')).ok, true);
    assert.deepEqual(heard(w, 'b803-friend'), []);
    gate.release();
    assert.equal((await answer).ok, true);
    await flush();
    await tick(w);
    assert.equal((await say(w, r.host, r.roomId, '확정 뒤 말')).ok, true);
    assert.deepEqual(heard(w, 'b803-friend'), ['확정 뒤 말']);
});

test('A01-B-804 글 검사: 빈 글·공백만 → EMPTY_MESSAGE, 151자 → MESSAGE_TOO_LONG, 글 방향 숨은 문자 → INVALID_CHARACTERS, 글 아닌 값 → INVALID_PAYLOAD (방송 0) / 150자·태그 글은 그대로 감', async (t) => {
    const { w, r } = await setup(t, 'b804', 2);
    const [host, guest] = r.uuids;
    assertRejected(await say(w, host, r.roomId, ''), 'EMPTY_MESSAGE');
    assertRejected(await say(w, host, r.roomId, ' \n  \n '), 'EMPTY_MESSAGE');
    assertRejected(await say(w, host, r.roomId, '탭\t글'), 'INVALID_CHARACTERS');
    assertRejected(await say(w, host, r.roomId, '가'.repeat(151)), 'MESSAGE_TOO_LONG');
    assertRejected(await say(w, host, r.roomId, 'abc‮def'), 'INVALID_CHARACTERS');
    assertRejected(await say(w, host, r.roomId, 'a\u0000b'), 'INVALID_CHARACTERS');
    assertRejected(await ask(w, host, SEND, { roomId: r.roomId, text: { toString: () => 'x' } }), 'INVALID_PAYLOAD');
    assertRejected(await ask(w, host, SEND, null), 'INVALID_PAYLOAD');
    assert.deepEqual(heard(w, guest), [], '거절된 말이 나감');

    assert.equal((await say(w, host, r.roomId, '나'.repeat(150))).ok, true);
    await tick(w);
    const tag = '<script>alert(1)</script><img src=x onerror=alert(2)>';
    assert.equal((await say(w, host, r.roomId, tag)).ok, true);
    assert.deepEqual(heard(w, guest), ['나'.repeat(150), tag]);
});

test('A01-B-805 도배: 0.5초 안 두 번째 → RATE_LIMITED(안 나감), 거절은 간격을 안 늘림, 0.5초 되면 감 / 다른 사람 간격은 따로', async (t) => {
    const { w, r } = await setup(t, 'b805', 2);
    const [host, guest] = r.uuids;
    assert.equal((await say(w, host, r.roomId, '하나')).ok, true);
    w.tick(499);
    assertRejected(await say(w, host, r.roomId, '둘'), 'RATE_LIMITED');
    assert.equal((await say(w, guest, r.roomId, '손님 말')).ok, true, '남의 간격에 막힘');
    w.tick(1);
    assert.equal((await say(w, host, r.roomId, '셋')).ok, true, '거절된 요청이 간격을 늘림');
    assert.deepEqual(heard(w, guest), ['하나', '손님 말', '셋']);
});

test('A01-B-806 금지어: 받는 글·답은 가려지고 보관(신고 증거)은 원문', async (t) => {
    const { w, db, r } = await setup(t, 'b806', 2);
    const [host, guest] = r.uuids;
    bannedWords.__setWordsForTests(['바보']);
    const reply = await say(w, host, r.roomId, '너 바보야');
    assert.equal(reply.message.text, '너 **야');
    assert.deepEqual(heard(w, guest), ['너 **야']);
    assert.equal((await report(w, guest, r.roomId, reply.message.messageId)).ok, true);
    assert.equal(db.evidence[0].messages[0].text, '너 바보야');
});

test('A01-B-807 신고: 화면이 대상 uuid를 바꿔 실어도 대상은 그 말 보낸 사람, reports.game_id = 방 id, 증거 = 방 말 전부(신고한 줄만 표시), 메모 다듬음', async (t) => {
    const { w, db, r } = await setup(t, 'b807', 3);
    const [host, guest, third] = r.uuids;
    await say(w, guest, r.roomId, '손님 첫 말');
    const bad = await say(w, host, r.roomId, '나쁜 말');
    await tick(w);
    await say(w, host, r.roomId, '방장 다음 말');

    const reply = await report(w, third, r.roomId, bad.message.messageId, { reasonCode: 'SPAM', memo: '  도배함  ', targetUuid: guest });
    assert.equal(reply.ok, true, JSON.stringify(reply));
    assert.equal(db.reports.length, 1);
    assert.deepEqual(
        { reporter: db.reports[0].reporter_id, target: db.reports[0].target_id, game: db.reports[0].game_id, reason: db.reports[0].reason_code, memo: db.reports[0].memo, status: db.reports[0].status },
        { reporter: third, target: host, game: r.roomId, reason: 'SPAM', memo: '도배함', status: 'OPEN' },
    );
    assert.equal(db.evidence.length, 1);
    assert.equal(db.evidence[0].report_id, reply.reportId);
    assert.equal(db.evidence[0].game_id, r.roomId);
    assert.deepEqual(db.evidence[0].messages.map((m) => [m.channel, m.text, m.reported]),
        [['ROOM', '손님 첫 말', false], ['ROOM', '나쁜 말', true], ['ROOM', '방장 다음 말', false]]);
});

test('A01-B-808 신고 거절: 자기 말 → SELF_REPORT, 없는 id·다른 방 말 id → MESSAGE_NOT_FOUND, 사유 목록 밖·메모 501자·id 모양 틀림 → INVALID_REPORT, 방 밖 사람 → NOT_IN_ROOM (DB 0줄)', async (t) => {
    const { w, db, r } = await setup(t, 'b808', 2);
    const [host, guest] = r.uuids;
    const other = await w.openRoom({ host: 'b808x-0', guests: ['b808x-1'], maxPlayers: 6 });
    w.connect('b808-lonely');
    const mine = await say(w, guest, r.roomId, '내 말');
    const elsewhere = await say(w, other.host, other.roomId, '다른 방 나쁜 말');
    const hostLine = await say(w, host, r.roomId, '방장 말');

    assertRejected(await report(w, guest, r.roomId, mine.message.messageId), 'SELF_REPORT');
    assertRejected(await report(w, guest, r.roomId, '6f1c2d3e-0000-4000-8000-000000000808'), 'MESSAGE_NOT_FOUND');
    assertRejected(await report(w, guest, r.roomId, elsewhere.message.messageId), 'MESSAGE_NOT_FOUND');
    assertRejected(await report(w, guest, other.roomId, elsewhere.message.messageId), 'NOT_IN_ROOM');
    assertRejected(await report(w, guest, r.roomId, hostLine.message.messageId, { reasonCode: 'HACKER' }), 'INVALID_REPORT');
    assertRejected(await report(w, guest, r.roomId, hostLine.message.messageId, { memo: 'x'.repeat(501) }), 'INVALID_REPORT');
    assertRejected(await report(w, guest, r.roomId, { $ne: null }), 'INVALID_REPORT');
    assertRejected(await report(w, 'b808-lonely', r.roomId, hostLine.message.messageId), 'NOT_IN_ROOM');
    assert.equal(db.reports.length, 0);
    assert.equal(db.evidence.length, 0);
});

test('A01-B-809 같은 상대 말 두 줄을 동시에 신고 → 한 건만 저장, 다른 하나 DUPLICATE_REPORT / 다시 눌러도 DUPLICATE_REPORT', async (t) => {
    const { w, db, r } = await setup(t, 'b809', 2);
    const [host, guest] = r.uuids;
    const first = await say(w, host, r.roomId, '나쁜 말 1');
    await tick(w);
    const second = await say(w, host, r.roomId, '나쁜 말 2');
    const replies = await Promise.all([
        w.sendLater(guest, REPORT, { roomId: r.roomId, messageId: first.message.messageId, reasonCode: 'ABUSE' }),
        w.sendLater(guest, REPORT, { roomId: r.roomId, messageId: second.message.messageId, reasonCode: 'ABUSE' }),
    ]);
    assert.deepEqual(replies.map((reply) => reply.ok).sort(), [false, true]);
    assert.equal(replies.find((reply) => !reply.ok).code, 'DUPLICATE_REPORT');
    assertRejected(await report(w, guest, r.roomId, first.message.messageId), 'DUPLICATE_REPORT');
    assert.equal(db.reports.length, 1);
    assert.equal(db.evidence.length, 1);
});

test('A01-B-810 방 하나 보관 상한: 상한+1줄 보낸 뒤 맨 처음 말 신고 → MESSAGE_NOT_FOUND, 보관 줄 수 = 상한', async (t) => {
    const { w, r } = await setup(t, 'b810', 2);
    const [host, guest] = r.uuids;
    const first = await say(w, host, r.roomId, '맨 처음');
    for (let i = 0; i < chatBuffer.MAX_MESSAGES_PER_ROOM; i += 1) {
        await tick(w);
        assert.equal((await say(w, host, r.roomId, `말 ${i}`)).ok, true);
    }
    assert.equal(chatBuffer.getRoomChatMessages(r.roomId).length, chatBuffer.MAX_MESSAGES_PER_ROOM);
    assertRejected(await report(w, guest, r.roomId, first.message.messageId), 'MESSAGE_NOT_FOUND');
});

test('A01-B-811 나간 사람: 보내기 NOT_IN_ROOM·방 말 못 받음, 남은 사람은 나간 사람 지난 말 신고 가능 / 모두 나가 방 없어지면 보관도 지움', async (t) => {
    const { w, db, r } = await setup(t, 'b811', 2);
    const [host, guest] = r.uuids;
    const said = await say(w, guest, r.roomId, '나가기 전 욕');
    await w.leave(guest);
    assertRejected(await say(w, guest, r.roomId, '나간 뒤 말'), 'NOT_IN_ROOM');
    await tick(w);
    await say(w, host, r.roomId, '혼자 남음');
    assert.deepEqual(heard(w, guest), ['나가기 전 욕']);
    assert.equal((await report(w, host, r.roomId, said.message.messageId)).ok, true);
    assert.equal(db.reports[0].target_id, guest);

    await w.leave(host);
    assert.deepEqual(chatBuffer.getRoomChatMessages(r.roomId), []);
    assertRejected(await say(w, host, r.roomId, '없는 방'), 'NOT_IN_ROOM');
});

test('A01-B-812 판 시작으로 방이 없어짐 → 보관 지움, 옛 방 id로 보내기·신고 거절', async (t) => {
    const { w, r } = await setup(t, 'b812', 5, 5);
    const said = await say(w, r.uuids[1], r.roomId, '시작 전 말');
    await w.startRoom(r);
    assert.deepEqual(chatBuffer.getRoomChatMessages(r.roomId), []);
    assertRejected(await say(w, r.host, r.roomId, '판 중 옛 방에 말'), 'NOT_IN_ROOM');
    assertRejected(await report(w, r.host, r.roomId, said.message.messageId), 'NOT_IN_ROOM');
});

test('A01-B-813 새 탭으로 다시 붙음: 옛 소켓 보내기 STALE_SOCKET·옛 소켓은 못 받음, 새 소켓이 방 채널에 다시 붙은 뒤엔 받음', async (t) => {
    const { w, r } = await setup(t, 'b813', 2);
    const [host, guest] = r.uuids;
    const oldSocket = w.sock(guest);
    const newSocket = w.connect(guest);
    // 접속 때 서버가 하는 방 채널 다시 붙이기 (connection/presence가 부르는 함수 그대로)
    await w.matchmaking.resyncRoomChannelOnReconnect(newSocket, guest);
    assertRejected(await say(w, guest, r.roomId, '옛 탭 말', {}, oldSocket), 'STALE_SOCKET');
    assert.equal((await say(w, host, r.roomId, '다시 왔네')).ok, true);
    assert.deepEqual(heard(w, guest, oldSocket), []);
    assert.deepEqual(heard(w, guest, newSocket), ['다시 왔네']);
});

// 12-13 대기방은 판이 아님: 대기방 신고 거절 글(화면이 그대로 띄울 수 있는 글)에 "판"이 없어야 함, 판 신고 중복 글은 그대로
test('A01-B-814 대기방 신고 거절 글에 "판" 없음: 중복·자기 말·없는 말·사유 틀림 / 판 신고 중복 글은 "이미 신고한 대상입니다." 그대로', async (t) => {
    const { w, r } = await setup(t, 'b814', 2);
    const [host, guest] = r.uuids;
    const hostLine = await say(w, host, r.roomId, '판 얘기 하는 말');
    await tick(w);
    const guestLine = await say(w, guest, r.roomId, '내 말');
    assert.equal((await report(w, guest, r.roomId, hostLine.message.messageId)).ok, true);
    const rejects = [
        await report(w, guest, r.roomId, hostLine.message.messageId),
        await report(w, guest, r.roomId, guestLine.message.messageId),
        await report(w, guest, r.roomId, '9e000000-0000-4000-8000-000000000814'),
        await report(w, guest, r.roomId, hostLine.message.messageId, { reasonCode: 'NOPE' }),
    ];
    assert.deepEqual(rejects.map((reply) => reply.code), ['DUPLICATE_REPORT', 'SELF_REPORT', 'MESSAGE_NOT_FOUND', 'INVALID_REPORT']);
    for (const reply of rejects) {
        assert.equal(typeof reply.message, 'string');
        assert.doesNotMatch(reply.message, /판/, `${reply.code}: ${reply.message}`);
    }

    // 판 신고 (같은 서비스, 판 id): 두 번째 → 같은 중복 글
    const reportService = require('../../services/ops/report');
    const GAME = '6f1c2d3e-0000-4000-8000-0000000c0814';
    const [A, B] = ['a1b2c3d4-0000-4000-8000-0000000c0001', 'a1b2c3d4-0000-4000-8000-0000000c0002'];
    const rows = [];
    const deps = {
        gameSessions: new Map([[GAME, { players: new Map([[A, {}], [B, {}]]) }]]),
        gameLookup: null,
        chatBuffer: { getGameChatMessages: () => [] },
        db: { Report: { findOne: async ({ where }) => rows.find((row) => row.reporter_id === where.reporter_id && row.target_id === where.target_id && row.game_id === where.game_id) ?? null,
            create: async (row) => { rows.push({ id: rows.length + 1, ...row }); return rows.at(-1); } } },
        now: () => new Date(),
    };
    const body = { targetUuid: A, gameId: GAME, reasonCode: 'ABUSE' };
    await reportService.submitReport({ reporterId: B, body }, deps);
    await assert.rejects(reportService.submitReport({ reporterId: B, body }, deps),
        (error) => error.code === 'DUPLICATE_REPORT' && error.message === '이미 신고한 대상입니다.');
});
