'use strict';

// 엣지 판 돌리기 — 잘못된 입력: 핵심 소켓 사건에 타입이 다른 값·아주 긴 값·없는 대상 id·다른 판/방 id·답 함수 없음을 넣어도 던지지 않고(서버 안 죽음) 답은 한 번·판/방 상태 그대로인지
// 목록 E1217-I-01~04 (2026-12-17 배포 전 엣지 시험), 돌리기: node --env-file=.env.test --test tests/flow/edge-2026-12-17-input.test.js
// 처리기를 진짜 등록 길(registerGameHandlers·registerMatchmakingHandlers)로 붙이고 소켓 사건으로 보냄 (세션 검사 감싸기는 빼고 처리기 그대로 봄)
const test = require('node:test');
const assert = require('node:assert/strict');

const H = require('./a09-grace-harness');
const { makeWorld, flush } = require('./a01b-world');

const { gs, core } = H;

const LONG = 'x'.repeat(100_000);

// 판 사건 이름 (판 나가기는 진짜 판 id면 정말 나가므로 따로 거름)
const GAME_EVENTS = [
    'acknowledge_role_reveal', 'ready_for_day_vote', 'submit_night_action', 'submit_joker_chat_message',
    'submit_game_chat_message', 'cast_day_vote', 'withdraw_day_vote', 'cast_tribunal_vote', 'send_emoji',
    'leave_game_session', 'get_session_snapshot', 'get_kick_result',
];

// 이상한 값 목록: [이름, 값, 진짜 판 id가 들었는지]
function gamePayloads(gameId, otherGameId, outsider) {
    const proto = JSON.parse(`{"__proto__":{"ok":true,"alive":true},"gameId":${JSON.stringify(gameId)},"targetId":"__proto__"}`);
    return [
        ['undefined', undefined, false],
        ['null', null, false],
        ['숫자', 0, false],
        ['글', 'gameId', false],
        ['배열', [gameId], false],
        ['참', true, false],
        ['빈 객체', {}, false],
        ['판 id 숫자', { gameId: 12345 }, false],
        ['판 id 배열', { gameId: [gameId] }, false],
        ['판 id 객체', { gameId: { id: gameId } }, false],
        ['판 id 10만 자', { gameId: LONG }, false],
        ['다른 판 id', { gameId: otherGameId, targetId: outsider, text: '남의 판', vote: 'GUILTY', dayIndex: 1 }, false],
        ['없는 대상', { gameId, targetId: 'no-such-player' }, true],
        ['대상 숫자', { gameId, targetId: 42 }, true],
        ['대상 객체', { gameId, targetId: { uuid: 'x' } }, true],
        ['대상 10만 자', { gameId, targetId: LONG }, true],
        ['다른 판 사람 대상', { gameId, targetId: outsider }, true],
        ['__proto__ 대상', proto, true],
        ['표 이상한 값', { gameId, dayIndex: 1, vote: 'MAYBE' }, true],
        ['표 숫자', { gameId, dayIndex: 1, vote: 1 }, true],
        ['날짜 글', { gameId, dayIndex: '1', vote: 'GUILTY' }, true],
        ['날짜 99', { gameId, dayIndex: 99, vote: 'GUILTY' }, true],
        ['채팅 10만 자', { gameId, text: LONG }, true],
        ['채팅 객체', { gameId, text: { toString: () => 'x' } }, true],
        ['이모티콘 객체', { gameId, itemId: { id: 1 } }, true],
        ['이모티콘 10만 자', { gameId, itemId: LONG }, true],
    ];
}

// 사건 하나 보냄: 던짐·답 횟수·답 모양을 모음
async function fire(socket, event, payload, withCallback = true) {
    const replies = [];
    let threw = null;
    try {
        if (withCallback === true) socket.trigger(event, payload, (body) => replies.push(body));
        else if (withCallback === 'string') socket.trigger(event, payload, 'not-a-function');
        else socket.trigger(event, payload);
    } catch (err) {
        threw = err;
    }
    await flush(4);
    return { replies, threw };
}

// 처리 안 된 거절 모으기 (시험 동안만)
function catchRejections(t) {
    const got = [];
    const onRejection = (reason) => got.push(reason);
    process.on('unhandledRejection', onRejection);
    t.after(() => process.off('unhandledRejection', onRejection));
    return got;
}

// 판 모양 지문 (단계·날짜·산 사람·표·밤 행동·재판 표), 이상한 입력 뒤 그대로여야 함
function fingerprint(session) {
    return JSON.stringify({
        phase: session.phase,
        dayPhase: session.phase === 'DAY' ? core.getDayPhase(session) : null,
        dayIndex: session.dayIndex,
        alive: [...session.players.values()].map((p) => [p.uuid, p.alive, p.isParticipating !== false]),
        dayVotes: [...(session.dayVotes ?? new Map()).entries()],
        nightActions: [...(session.nightActions ?? new Map()).entries()],
        tribunalVotes: [...(session.tribunal?.votes ?? new Map()).entries()],
    });
}

// 한 단계에서 판 사건 전부 × 이상한 값 전부 (산 사람 둘이 보냄)
async function fuzzGame(t, w, otherGameId, outsider, rejections, label) {
    const problems = [];
    const before = fingerprint(w.session);
    const senders = [w.firstOf('JOKER'), w.nonJokers()[0]];
    for (const uuid of senders) {
        for (const event of GAME_EVENTS) {
            for (const [name, payload, hasRealId] of gamePayloads(w.gameId, otherGameId, outsider)) {
                if (event === 'leave_game_session' && hasRealId) continue;
                const { replies, threw } = await fire(w.sock(uuid), event, payload);
                const where = `${label} ${event} ${name}`;
                if (threw) problems.push(`${where}: 던짐 ${threw.message}`);
                if (replies.length > 1) problems.push(`${where}: 답 ${replies.length}번`);
                if (replies.length === 1 && typeof replies[0]?.ok !== 'boolean') problems.push(`${where}: 답 모양 ${JSON.stringify(replies[0])?.slice(0, 80)}`);
                // ok 답이어도 되는 것: 역할 확인(역할 공개 뒤엔 아무 일 없는 ok, A02-B-221)·판 나가기(판에 없으면 ok, A09-B-232)·추방 결과 묻기(결과 없음 ok)
                // 스냅샷은 판 id 없이도 됨(A09-B-452) → 남의·이상한 판 id로 ok만 막음, 표 거두기·낮 준비는 진짜 판 id면 남는 칸 무시하고 ok
                const OK_ANYWAY = ['acknowledge_role_reveal', 'leave_game_session', 'get_kick_result'];
                const ok = replies[0]?.ok === true;
                if (ok && event === 'get_session_snapshot' && payload?.gameId !== undefined && payload?.gameId !== w.gameId) problems.push(`${where}: 남의·이상한 판 id로 스냅샷 ok`);
                if (ok && !hasRealId && !OK_ANYWAY.includes(event) && event !== 'get_session_snapshot') problems.push(`${where}: 판 id 없이 ok`);
                if (ok && hasRealId && ![...OK_ANYWAY, 'get_session_snapshot', 'ready_for_day_vote', 'withdraw_day_vote'].includes(event)) {
                    problems.push(`${where}: 받아들임 ${JSON.stringify(replies[0]).slice(0, 80)}`);
                }
                // 답 함수 없음·함수 아닌 답 자리
                for (const mode of [false, 'string']) {
                    const r = await fire(w.sock(uuid), event, payload, mode);
                    if (r.threw) problems.push(`${where} (답 함수 ${mode === false ? '없음' : '글'}): 던짐 ${r.threw.message}`);
                }
            }
        }
    }
    // 낮 준비(ready_for_day_vote)는 진짜 판 id만 있으면 받아들이는 정상 요청 → 투표 단계에선 바뀌는 것 없음
    const after = fingerprint(w.session);
    if (before !== after) problems.push(`${label}: 판 상태 바뀜\n전 ${before}\n뒤 ${after}`);
    if (rejections.length) problems.push(`${label}: 처리 안 된 거절 ${rejections.map((r) => r?.message ?? r).join(' / ')}`);
    return problems;
}

// 판 하나 + 옆 판 하나(다른 판 id·다른 판 사람), 판 사람 소켓에 진짜 사건 등록
function gameTable(t, { id, n, roleCounts }) {
    const w = H.setup(t, { id, n, roleCounts });
    const other = H.gf.startGame({ id: `${id}-other`, n: 5, prefix: `${id}-o` });
    for (const uuid of w.ids) gs.registerGameHandlers(w.io, w.sock(uuid), uuid);
    return { w, otherGameId: other.id, outsider: [...other.players.keys()][0] };
}

test('E1217-I-01 6명 J1D1 낮 투표 중: 판 사건 12개 × 이상한 값 26개(+답 함수 없음·글) → 던짐 0·답 한 번·이상한 값 거절, 표·산 사람·단계 그대로', async (t) => {
    const rejections = catchRejections(t);
    const { w, otherGameId, outsider } = gameTable(t, { id: 'e17i01', n: 6, roleCounts: { JOKER: 1, DOCTOR: 1 } });
    w.toVote();
    const problems = await fuzzGame(t, w, otherGameId, outsider, rejections, '낮 투표');
    assert.deepEqual(problems, []);
});

test('E1217-I-02 6명 J1D1 밤 광대 차례·재판 중: 같은 묶음 → 던짐 0·답 한 번·거절, 밤 행동·재판 표·산 사람 그대로', async (t) => {
    const rejections = catchRejections(t);
    const { w, otherGameId, outsider } = gameTable(t, { id: 'e17i02', n: 6, roleCounts: { JOKER: 1, DOCTOR: 1 } });
    await w.toNight();
    assert.equal(core.getCurrentNightTurnRole(w.session), 'JOKER');
    const night = await fuzzGame(t, w, otherGameId, outsider, rejections, '밤');
    assert.deepEqual(night, []);
    // 밤 넘겨 다음 낮 → 재판
    await w.quickNight();
    await w.toTribunal(w.nonJokers()[1]);
    const tribunal = await fuzzGame(t, w, otherGameId, outsider, rejections, '재판');
    assert.deepEqual(tribunal, []);
});

// ── 대기방 사건 ──

const ROOM_EVENTS = [
    'create_room', 'join_room_by_code', 'join_public_room', 'set_ready', 'update_room_settings',
    'get_room_settings_update_result', 'kick_room_player', 'start_game', 'delete_room',
    'submit_room_chat_message', 'report_room_chat_message', 'accept_game_invite', 'get_game_invite_result',
    'return_to_room', 'get_current_room', 'get_public_rooms',
];
// 답 없는 사건 (실패는 room_join_failed 알림)
const NO_ACK = new Set(['join_room_by_code', 'join_public_room']);

function roomPayloads(roomId, otherRoomId, host) {
    return [
        ['undefined', undefined],
        ['null', null],
        ['숫자', 7],
        ['글', LONG],
        ['배열', [roomId]],
        ['빈 객체', {}],
        ['방 id 숫자', { roomId: 1, expectedSettingsVersion: 1, isReady: true }],
        ['방 id 10만 자', { roomId: LONG, expectedSettingsVersion: 1, isReady: true }],
        ['다른 방 id', { roomId: otherRoomId, expectedSettingsVersion: 1, isReady: 'yes', text: '남의 방' }],
        ['버전 글', { roomId, expectedSettingsVersion: '1', isReady: 'true' }],
        ['정원 이상', { roomId, requestId: 'r1', expectedSettingsVersion: 1, accessType: 'code', maxPlayers: 99, jokerCount: -1, dayDiscussionTime: 'x', dayVoteTime: 60, nightActionTime: 60 }],
        ['정원 객체', { roomId, requestId: { a: 1 }, expectedSettingsVersion: 1, maxPlayers: { n: 5 }, roleCounts: { __proto__: { JOKER: 9 } } }],
        ['코드 10만 자', { roomCode: LONG, roomId }],
        ['코드 숫자', { roomCode: 123456 }],
        ['추방 대상 방장', { requestId: 'k1', bootEpoch: 'x', roomId, roomInstanceId: null, requesterMembershipId: 1, targetUuid: host, targetMembershipId: [] }],
        ['채팅 10만 자', { roomId, text: LONG }],
        ['채팅 객체', { roomId, text: { toString: () => 'x' } }],
        ['신고 이상', { roomId, messageId: { id: 1 }, reason: LONG, memo: 5 }],
        ['초대 id 이상', { inviteId: { id: 1 } }],
        ['초대 id 10만 자', { inviteId: LONG }],
        ['__proto__', JSON.parse(`{"__proto__":{"ok":true,"isHost":true},"roomId":${JSON.stringify(roomId)}}`)],
    ];
}

async function fuzzRoom(w, r, sender, otherRoomId, rejections, label) {
    const problems = [];
    const snap = async () => JSON.stringify(await w.currentRoom(r.host));
    const before = await snap();
    for (const event of ROOM_EVENTS) {
        // 방장의 방 지우기는 값과 상관없이 정상 요청(방이 지워짐) → 손님만 보냄
        if (event === 'delete_room' && sender === r.host) continue;
        for (const [name, payload] of roomPayloads(r.roomId, otherRoomId, r.host)) {
            const { replies, threw } = await fire(w.sock(sender), event, payload);
            const where = `${label} ${event} ${name}`;
            if (threw) problems.push(`${where}: 던짐 ${threw.message}`);
            if (replies.length > 1) problems.push(`${where}: 답 ${replies.length}번`);
            if (!NO_ACK.has(event) && replies.length === 0 && !['get_current_room', 'get_public_rooms'].includes(event)) problems.push(`${where}: 답 없음`);
            if (replies.length === 1 && typeof replies[0]?.ok !== 'boolean' && !['get_current_room', 'get_public_rooms'].includes(event)) problems.push(`${where}: 답 모양 ${JSON.stringify(replies[0])?.slice(0, 80)}`);
            for (const mode of [false, 'string']) {
                const again = await fire(w.sock(sender), event, payload, mode);
                if (again.threw) problems.push(`${where} (답 함수 ${mode === false ? '없음' : '글'}): 던짐 ${again.threw.message}`);
            }
        }
    }
    const after = await snap();
    if (before !== after) problems.push(`${label}: 방 상태 바뀜\n전 ${before}\n뒤 ${after}`);
    if (rejections.length) problems.push(`${label}: 처리 안 된 거절 ${rejections.map((x) => x?.message ?? x).join(' / ')}`);
    return problems;
}

test('E1217-I-03 정원 6·5명 대기방(+옆 방): 손님이 대기방 사건 16개 × 이상한 값 21개(+답 함수 없음·글) → 던짐 0·답 한 번(답 있는 사건)·명단·설정·방장·준비 그대로', async (t) => {
    const rejections = catchRejections(t);
    const w = makeWorld(t);
    const [host, ...guests] = w.names('e17i03', 5);
    const r = await w.openRoom({ host, guests, maxPlayers: 6 });
    const other = await w.openRoom({ host: 'e17i03-other', guests: [], maxPlayers: 5 });
    const problems = await fuzzRoom(w, r, guests[1], other.roomId, rejections, '손님');
    assert.deepEqual(problems, []);
});

test('E1217-I-04 같은 대기방 방장이 같은 묶음(방 지우기 빼고) → 던짐 0·답 한 번·명단·설정·방장·준비 그대로', async (t) => {
    const rejections = catchRejections(t);
    const w = makeWorld(t);
    const [host, ...guests] = w.names('e17i04', 5);
    const r = await w.openRoom({ host, guests, maxPlayers: 6 });
    const other = await w.openRoom({ host: 'e17i04-other', guests: [], maxPlayers: 5 });
    const problems = await fuzzRoom(w, r, host, other.roomId, rejections, '방장');
    assert.deepEqual(problems, []);
});
