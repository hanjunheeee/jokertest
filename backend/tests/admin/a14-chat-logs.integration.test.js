'use strict';

// 관리자 채팅 기록 시험 (시험 DB): 진짜 로그인한 관리자로 찾기(판·방·사람·기간·채널·낱말)·커서, 진행 중 판 숨김, 볼 때 VIEW_CHAT_LOG, 한 줄·한 방 지우기(사유 꼭) + CHAT_LOG_DELETE, 이모티콘 줄, 쓰기 확인값 없으면 403
// 목록 A14-B-310~320 (돌리기: AGENT_NAME=<이름> bash ../tools/시험도구/with-lock.sh testdb node --env-file=.env.test --env-file=.env.testdb --test --test-concurrency=1 tests/admin/a14-chat-logs.integration.test.js)
const TEST_DB_URL = process.env.F01_TEST_DATABASE_URL;
// 모델이 읽는 주소를 시험 DB로 (값 없으면 닿지 않는 곳 → 건너뜀), 꼭 models require보다 먼저
process.env.DATABASE_URL = TEST_DB_URL || 'mysql://blocked:blocked@127.0.0.1:1/blocked_test_db';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');

const H = require('./a14-ops-helpers');

const { db } = H;
const ctx = H.useAdminFile();
const agent = () => ctx.app.agent;
const MIN = 60_000;

// 판 결과 한 줄 (= 끝난 판)
async function endGame(gameId, roomId) {
    const now = Date.now();
    await db.GameResult.create({
        id: gameId, room_id: roomId, started_at: new Date(now - 20 * MIN), ended_at: new Date(now - MIN), winner: 'CITIZEN',
        win_reason: 'ALL_JOKERS_ELIMINATED', day_index: 2, player_count: 5,
    });
}

// 채팅 기록 줄 넣기 (시험마다 새 방·판·사람), at = 몇 분 전
let seq = 0;
async function addLines(lines) {
    const rows = lines.map((line) => {
        seq += 1;
        return {
            scope: line.gameId ? 'GAME' : 'ROOM',
            room_id: line.roomId,
            room_code: line.roomCode ?? null,
            game_id: line.gameId ?? null,
            channel: line.channel ?? (line.gameId ? 'DAY' : 'ROOM'),
            day_index: line.gameId ? 1 : null,
            phase: line.gameId ? 'DAY' : null,
            message_id: crypto.randomUUID(),
            sender_uuid: line.sender,
            nickname: line.nickname ?? `닉${seq}`,
            text: line.text,
            sent_at: new Date(Date.now() - (line.minutesAgo ?? 1) * MIN),
        };
    });
    await db.ChatLog.bulkCreate(rows);
    return db.ChatLog.findAll({ where: { message_id: rows.map((row) => row.message_id) }, order: [['id', 'ASC']], raw: true });
}

// 방 하나: 대기방 2줄 + 끝난 판 2줄 + 진행 중 판 2줄
async function scene(label) {
    const roomId = crypto.randomUUID();
    const ended = crypto.randomUUID();
    const running = crypto.randomUUID();
    const a = crypto.randomUUID();
    const b = crypto.randomUUID();
    const roomCode = `Q${crypto.randomBytes(3).toString('hex').toUpperCase().slice(0, 5)}`;
    await endGame(ended, roomId);
    const rows = await addLines([
        { roomId, roomCode, sender: a, text: `${label} 대기방 안녕`, minutesAgo: 30 },
        { roomId, roomCode, sender: b, text: `${label} 대기방 50%_할인`, minutesAgo: 29 },
        { roomId, roomCode, gameId: ended, sender: a, text: `${label} 끝난 판 낮 말`, minutesAgo: 20 },
        { roomId, roomCode, gameId: ended, sender: b, channel: 'JOKER', text: `${label} 끝난 판 밤 말`, minutesAgo: 19 },
        { roomId, roomCode, gameId: running, sender: a, text: `${label} 진행 중 낮 말`, minutesAgo: 2 },
        { roomId, roomCode, gameId: running, sender: b, channel: 'JOKER', text: `${label} 진행 중 밤 말`, minutesAgo: 1 },
    ]);
    return { roomId, roomCode, ended, running, a, b, rows };
}

const texts = (res) => res.body.items.map((item) => item.text);

test('A14-B-310 방 id로 찾기 → 대기방·끝난 판 4줄만 (진행 중 판 2줄 안 보임), 늦게 넣은 것부터', async (t) => {
    if (H.noDb(t)) return;
    const s = await scene('310');
    const res = await agent().get(`/admin-api/chat-logs?roomId=${s.roomId}`);
    assert.equal(res.status, 200, res.body?.code);
    assert.deepEqual(texts(res), ['310 끝난 판 밤 말', '310 끝난 판 낮 말', '310 대기방 50%_할인', '310 대기방 안녕']);
    assert.equal(res.body.nextBefore, null);
});

test('A14-B-311 진행 중 판 id로 찾기 → 0줄 + gameEnded false / 끝난 판 → 2줄 + gameEnded true', async (t) => {
    if (H.noDb(t)) return;
    const s = await scene('311');
    const running = await agent().get(`/admin-api/chat-logs?gameId=${s.running}`);
    assert.equal(running.status, 200);
    assert.deepEqual(running.body.items, []);
    assert.equal(running.body.gameEnded, false);
    const ended = await agent().get(`/admin-api/chat-logs?gameId=${s.ended}`);
    assert.deepEqual(texts(ended), ['311 끝난 판 밤 말', '311 끝난 판 낮 말']);
    assert.equal(ended.body.gameEnded, true);
});

test('A14-B-312 판 결과 없이 6시간 넘게 지난 판(서버가 죽은 판) 채팅은 보임', async (t) => {
    if (H.noDb(t)) return;
    const roomId = crypto.randomUUID();
    const crashed = crypto.randomUUID();
    await addLines([{ roomId, gameId: crashed, sender: crypto.randomUUID(), text: '312 죽은 서버 판', minutesAgo: 6 * 60 + 5 }]);
    const res = await agent().get(`/admin-api/chat-logs?gameId=${crashed}`);
    assert.deepEqual(texts(res), ['312 죽은 서버 판']);
});

test('A14-B-313 사람 + 채널 + 낱말(%·_ 글자 그대로) → 그 줄만, 방 코드 소문자로도 찾음', async (t) => {
    if (H.noDb(t)) return;
    const s = await scene('313');
    const byWord = await agent().get(`/admin-api/chat-logs?userUuid=${s.b}&q=${encodeURIComponent('50%_')}`);
    assert.deepEqual(texts(byWord), ['313 대기방 50%_할인']);
    const wildcard = await agent().get(`/admin-api/chat-logs?roomId=${s.roomId}&q=${encodeURIComponent('%')}`);
    assert.deepEqual(texts(wildcard), ['313 대기방 50%_할인'], '% 가 아무 글자로 안 풀림');
    const jokerOnly = await agent().get(`/admin-api/chat-logs?roomCode=${s.roomCode.toLowerCase()}&channel=JOKER`);
    assert.deepEqual(texts(jokerOnly), ['313 끝난 판 밤 말']);
});

test('A14-B-314 낱말만 → 400 q, 기간 32일 → 400 to, 모르는 칸 → 400', async (t) => {
    if (H.noDb(t)) return;
    H.assertInvalid(await agent().get('/admin-api/chat-logs?q=%EC%95%88%EB%85%95'), 'q');
    H.assertInvalid(await agent().get('/admin-api/chat-logs?from=2026-11-01&to=2026-12-02'), 'to');
    H.assertInvalid(await agent().get('/admin-api/chat-logs?nickname=x'), 'nickname');
});

test('A14-B-315 한 줄씩 커서: limit 1로 4번 → 겹침 없이 4줄, 마지막 nextBefore null', async (t) => {
    if (H.noDb(t)) return;
    const s = await scene('315');
    const seen = [];
    let before = null;
    for (let i = 0; i < 4; i += 1) {
        const res = await agent().get(`/admin-api/chat-logs?roomId=${s.roomId}&limit=1${before ? `&before=${before}` : ''}`);
        assert.equal(res.body.items.length, 1);
        seen.push(res.body.items[0].text);
        before = res.body.nextBefore;
    }
    assert.equal(before, null);
    assert.equal(new Set(seen).size, 4);
});

test('A14-B-316 볼 때마다 VIEW_CHAT_LOG 한 줄 (대상·찾기 조건·줄 수)', async (t) => {
    if (H.noDb(t)) return;
    const s = await scene('316');
    const before = (await H.myAudits(ctx.app.admin, { action: 'VIEW_CHAT_LOG', targetId: s.ended })).length;
    await agent().get(`/admin-api/chat-logs?gameId=${s.ended}&q=${encodeURIComponent('밤')}`);
    const rows = await H.myAudits(ctx.app.admin, { action: 'VIEW_CHAT_LOG', targetId: s.ended });
    assert.equal(rows.length, before + 1);
    assert.deepEqual(rows.at(-1).after_value, { filters: { gameId: s.ended, q: '밤' }, count: 1 });
});

test('A14-B-317 한 줄 지우기 → 그 줄만 사라짐 + CHAT_LOG_DELETE(원문 없음) / 진행 중 판 줄·없는 줄 → 404', async (t) => {
    if (H.noDb(t)) return;
    const s = await scene('317');
    const target = s.rows[0];
    const res = await agent().request('DELETE', `/admin-api/chat-logs/${target.id}`, { body: { reason: '개인정보' } });
    assert.equal(res.status, 200, res.body?.code);
    assert.deepEqual(res.body, { ok: true, deleted: 1 });
    assert.equal(await db.ChatLog.count({ where: { room_id: s.roomId } }), 5);
    const [audit] = await H.myAudits(ctx.app.admin, { action: 'CHAT_LOG_DELETE', targetId: target.id });
    assert.equal(audit.reason, '개인정보');
    assert.equal(JSON.stringify(audit).includes(target.text), false, '지운 원문이 기록에 남음');

    const running = s.rows.find((row) => row.game_id === s.running);
    const withReason = { body: { reason: '시험' } };
    assert.equal((await agent().request('DELETE', `/admin-api/chat-logs/${running.id}`, withReason)).status, 404);
    assert.equal((await agent().request('DELETE', `/admin-api/chat-logs/${target.id}`, withReason)).status, 404, '두 번째는 없음');

    // 사유 없으면 400 REASON_REQUIRED, 줄 그대로
    const other = s.rows.find((row) => row.id !== target.id && row.game_id !== s.running);
    const noReason = await agent().request('DELETE', `/admin-api/chat-logs/${other.id}`, { body: { reason: '  ' } });
    assert.equal(noReason.status, 400);
    assert.equal(noReason.body.code, 'REASON_REQUIRED');
    assert.equal(await db.ChatLog.count({ where: { room_id: s.roomId } }), 5);
});

test('A14-B-318 한 방 지우기 → 대기방·끝난 판 4줄 지움, 진행 중 판 2줄은 남음 + CHAT_LOG_DELETE(chat_room, 4줄)', async (t) => {
    if (H.noDb(t)) return;
    const s = await scene('318');
    // 사유 없으면 400 REASON_REQUIRED, 한 줄도 안 지움
    const noReason = await agent().request('DELETE', `/admin-api/chat-logs/rooms/${s.roomId}`, {});
    assert.equal(noReason.status, 400);
    assert.equal(noReason.body.code, 'REASON_REQUIRED');
    assert.equal(await db.ChatLog.count({ where: { room_id: s.roomId } }), 6);
    const res = await agent().request('DELETE', `/admin-api/chat-logs/rooms/${s.roomId}`, { body: { reason: '신고 처리 끝' } });
    assert.deepEqual(res.body, { ok: true, deleted: 4 });
    const left = await db.ChatLog.findAll({ where: { room_id: s.roomId }, raw: true });
    assert.deepEqual(left.map((row) => row.game_id), [s.running, s.running]);
    const [audit] = await H.myAudits(ctx.app.admin, { action: 'CHAT_LOG_DELETE', targetId: s.roomId });
    assert.equal(audit.target_type, 'chat_room');
    assert.equal(audit.before_value.count, 4);
    assert.equal(audit.reason, '신고 처리 끝');
    assert.equal((await agent().request('DELETE', `/admin-api/chat-logs/rooms/${s.roomId}`, { body: { reason: '시험' } })).status, 404, '보이는 줄 없음');
});

test('A14-B-319 쓰기 확인값 없이 지우기 → 403, 줄 그대로', async (t) => {
    if (H.noDb(t)) return;
    const s = await scene('319');
    const res = await agent().request('DELETE', `/admin-api/chat-logs/${s.rows[0].id}`, { headers: { 'x-admin-csrf': undefined } });
    assert.equal(res.status, 403);
    assert.equal(await db.ChatLog.count({ where: { room_id: s.roomId } }), 6);
});

test('A14-B-320 이모티콘 줄(채널 EMOJI): 끝난 판 것만 보임, 진행 중 판 것은 숨김 (채팅과 같은 규칙), channel=EMOJI로 골라 찾기', async (t) => {
    if (H.noDb(t)) return;
    const s = await scene('320');
    await addLines([
        { roomId: s.roomId, roomCode: s.roomCode, gameId: s.ended, sender: s.a, channel: 'EMOJI', text: 'emo-smile', minutesAgo: 18 },
        { roomId: s.roomId, roomCode: s.roomCode, gameId: s.running, sender: s.b, channel: 'EMOJI', text: 'emo-cry', minutesAgo: 1 },
    ]);
    const res = await agent().get(`/admin-api/chat-logs?roomId=${s.roomId}&channel=EMOJI`);
    assert.equal(res.status, 200, res.body?.code);
    assert.deepEqual(res.body.items.map((item) => [item.channel, item.gameId, item.text]), [['EMOJI', s.ended, 'emo-smile']]);
});
