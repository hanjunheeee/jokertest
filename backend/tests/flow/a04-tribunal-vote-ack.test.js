'use strict';

// 재판 표 내기 답 흐름 시험: 성공 답·낸 사람만 진행 알림·표 값 안 샘·모양 틀림·옛 창·남의 판·판 밖 사람 (가짜 소켓·가짜 시계)
// 목록 docs/게임_의도_2026-11-15/시험목록/A04-재판.md A04-B-146~153, 218
const test = require('node:test');
const assert = require('node:assert/strict');

const W = require('./a04-world');

const { gf } = W;

// 첫 낮까지 차린 판 + 피고(첫 시민) + 재판 진입
async function openWorld(t, spec) {
    const w = W.toFirstDay(W.setupWorld(t, spec));
    const defendant = gf.nonJokers(w.session)[0];
    await W.openTribunal(w, defendant);
    return { w, defendant };
}

// 그 사람 스냅샷의 "재판 표 냈음" 표시 (표가 적혔는지 겉으로 보는 곳)
async function hasSubmitted(w, uuid) {
    const snap = await W.snapshot(w, uuid);
    assert.equal(snap.ok, true, `스냅샷 실패: ${snap.code}`);
    return snap.self.hasSubmittedTribunalVote;
}

test('A04-B-146 6명 판 cast_tribunal_vote 유죄 → 답 { ok: true, gameId, dayIndex, vote: GUILTY }', async (t) => {
    const { w } = await openWorld(t, { id: 'a04v146', n: 6, settings: { tribunalTime: 60 } });
    const [voter] = W.tribunalVoters(w);
    const reply = await W.cast(w, voter, 'GUILTY');
    assert.equal(reply.ok, true);
    assert.equal(reply.gameId, w.session.id);
    assert.equal(reply.dayIndex, 1);
    assert.equal(reply.vote, 'GUILTY');
});

// 12-03 b0e78a29에서 재판 표도 판 전원에게 진행 알림(낸 수·피고 유죄 수)이 가게 바뀌었다가 12-12에 되돌림 (화면은 안 그리고 사용자 결정 C-002로 숨기는 값)
// 남이 새로고침해서 받는 스냅샷에도 유죄 수가 안 실리는지 같이 봄
test('A04-B-147 7명 판 유죄 표 냄 → 낸 사람만 session_self_progress(hasSubmittedTribunalVote true, 유죄 수 칸 없음), 다른 사람 0번, 남의 스냅샷에도 유죄 수 없음', async (t) => {
    const { w } = await openWorld(t, { id: 'a04v147', n: 7, settings: { tribunalTime: 60 } });
    const [voter, other] = W.tribunalVoters(w);
    const before = new Map(w.uuids.map((u) => [u, W.countFor(w, u, 'session_self_progress')]));
    assert.equal((await W.cast(w, voter, 'GUILTY')).ok, true);
    for (const uuid of w.uuids) {
        const added = w.received(uuid, 'session_self_progress').slice(before.get(uuid));
        if (uuid === voter) {
            assert.equal(added.length, 1);
            assert.equal(added[0].payload.self.hasSubmittedTribunalVote, true);
            assert.equal(Object.hasOwn(added[0].payload, 'publicVoteReceiptCounts'), false, '낸 사람 알림에 유죄 수');
        } else {
            assert.equal(added.length, 0, `${uuid}도 받음`);
        }
    }
    const snap = await W.snapshot(w, other);
    assert.equal(snap.ok, true);
    assert.equal(Object.hasOwn(snap, 'publicVoteReceiptCounts'), false, '남의 스냅샷에 유죄 수');
});

// 12-12 실제로 써 보기: 표 안 낸 사람이 새로고침하면 스냅샷 진행 칸에 낸 수(doneCount)가 그대로 옴
// 누가 나갈 때 판 전원에게 가는 알림 두 개(참여 바뀜·각자 진행)도 같은 진행 칸을 실어 같이 봄
test('A04-B-314 7명 판 2명 유죄 표 뒤 표 안 낸 사람 → 새로고침 스냅샷·누가 나갈 때 알림 둘 다 낸 수 없음 (투표할 사람 수는 있음)', async (t) => {
    const { w } = await openWorld(t, { id: 'a04v314', n: 7, settings: { tribunalTime: 60 } });
    const [first, second, watcher, leaver] = W.tribunalVoters(w);
    assert.equal((await W.cast(w, first, 'GUILTY')).ok, true);
    assert.equal((await W.cast(w, second, 'GUILTY')).ok, true);
    const snap = await W.reconnect(w, watcher);
    assert.equal(snap.ok, true);
    assert.equal(snap.self.hasSubmittedTribunalVote, false);
    assert.deepEqual(snap.progress, { kind: 'TRIBUNAL', doneCount: null, requiredCount: 6 });
    // 표 안 낸 다른 사람이 나감 → 판 전원에게 참여 바뀜·각자 진행 알림
    assert.equal((await W.leave(w, leaver)).ok, true);
    const changed = w.received(watcher, 'session_participation_changed').at(-1)?.payload;
    const selfProgress = w.received(watcher, 'session_self_progress').at(-1)?.payload;
    assert.ok(changed && selfProgress, '나감 알림 못 받음');
    assert.equal(changed.progress.doneCount, null, '참여 바뀜 알림에 낸 수');
    assert.equal(selfProgress.progress.doneCount, null, '각자 진행 알림에 낸 수');
    assert.equal(selfProgress.self.hasSubmittedTribunalVote, false);
    // 표는 그대로 2개 (숨긴 건 보여 주는 값뿐)
    assert.equal(w.session.tribunal.votes.size, 2);
});

test('A04-B-148 8명 판 다 차기 전 표 3개 → 판 채널로 표 값이 담긴 알림 0번', async (t) => {
    const { w } = await openWorld(t, { id: 'a04v148', n: 8, settings: { tribunalTime: 60 } });
    const [a, b, c] = W.tribunalVoters(w);
    const broadcastsBefore = w.io.broadcasts.length;
    const receivedBefore = new Map(w.uuids.map((u) => [u, w.sock(u).received.length]));
    assert.equal((await W.cast(w, a, 'GUILTY')).ok, true);
    assert.equal((await W.cast(w, b, 'NOT_GUILTY')).ok, true);
    assert.equal((await W.cast(w, c, 'GUILTY')).ok, true);
    // 판 채널 방송에 표 값 없음
    for (const sent of w.io.broadcasts.slice(broadcastsBefore)) {
        assert.equal(JSON.stringify(sent.payload).includes('GUILTY'), false, `${sent.event}에 표 값`);
    }
    // 낸 사람 셋 말고는 받은 알림에도 표 값 없음
    for (const uuid of w.uuids.filter((u) => ![a, b, c].includes(u))) {
        for (const got of w.sock(uuid).received.slice(receivedBefore.get(uuid))) {
            assert.equal(JSON.stringify(got.payload).includes('GUILTY'), false, `${uuid}가 받은 ${got.event}에 표 값`);
        }
    }
});

// 149~151: 보내는 값 모양이 틀림 → INVALID_PAYLOAD, 표 안 적힘
[
    { label: '보내는 값이 배열', payload: (w) => [w.session.id, 1, 'GUILTY'] },
    { label: 'gameId 숫자', payload: (w) => ({ gameId: 123, dayIndex: w.session.dayIndex, vote: 'GUILTY' }) },
    { label: 'dayIndex 글자', payload: (w) => ({ gameId: w.session.id, dayIndex: '1', vote: 'GUILTY' }) },
].forEach(({ label, payload }, i) => {
    test(`A04-B-${149 + i} 5명 판 ${label} → INVALID_PAYLOAD, 표 안 적힘`, async (t) => {
        const { w } = await openWorld(t, { id: `a04v${149 + i}`, n: 5, settings: { tribunalTime: 60 } });
        const [voter] = W.tribunalVoters(w);
        const reply = await W.castRaw(w, voter, payload(w));
        assert.equal(reply.ok, false);
        assert.equal(reply.code, 'INVALID_PAYLOAD');
        assert.equal(await hasSubmitted(w, voter), false);
    });
});

test('A04-B-152 6명 판 같은 계정 새 창이 붙은 뒤 옛 창에서 냄 → STALE_SOCKET, 표 안 적힘', async (t) => {
    const { w } = await openWorld(t, { id: 'a04v152', n: 6, settings: { tribunalTime: 60 } });
    const [voter] = W.tribunalVoters(w);
    const oldSocket = w.sock(voter);
    assert.equal((await W.reconnect(w, voter)).ok, true);
    const reply = await W.castRaw(w, voter, { gameId: w.session.id, dayIndex: 1, vote: 'GUILTY' }, oldSocket);
    assert.equal(reply.ok, false);
    assert.equal(reply.code, 'STALE_SOCKET');
    assert.equal(await hasSubmitted(w, voter), false);
});

test('A04-B-153 10명 판 다른 판 gameId로 냄 → STALE_SESSION_MISMATCH 거절, 두 판 다 표 없음', async (t) => {
    const [mine, other] = W.setupWorlds(t, [
        { id: 'a04v153a', n: 10, settings: { tribunalTime: 60 } },
        { id: 'a04v153b', n: 5, settings: { tribunalTime: 60 } },
    ]);
    W.toFirstDay(mine);
    W.toFirstDay(other);
    await W.openTribunal(mine, gf.nonJokers(mine.session)[0]);
    // 다른 판도 재판 중 (판 규칙 함수로 바로 세움)
    gf.toTribunal(other.session, gf.nonJokers(other.session)[0]);
    const [voter] = W.tribunalVoters(mine);
    const reply = await W.castRaw(mine, voter, { gameId: other.session.id, dayIndex: other.session.dayIndex, vote: 'GUILTY' });
    assert.equal(reply.ok, false);
    assert.equal(reply.code, 'STALE_SESSION_MISMATCH');
    // 낸 수는 스냅샷에 안 실림(A04-B-314) → 서버 표 통을 바로 봄
    assert.equal(mine.session.tribunal.votes.size, 0);
    assert.equal(other.session.tribunal.votes.size, 0);
});

test('A04-B-218 5명 판 판 밖 계정이 그 판 gameId로 냄 → NOT_IN_SESSION 거절, 표 없음', async (t) => {
    const { w } = await openWorld(t, { id: 'a04v218', n: 5, settings: { tribunalTime: 60 } });
    // 판 밖 계정: 접속은 했지만 판 참가자가 아님
    const outsider = 'a04v218-outsider';
    const socket = gf.createFakeSocket(outsider);
    w.io.sockets.sockets.set(socket.id, socket);
    w.registry.set(outsider, socket.id);
    const reply = await W.castRaw(w, outsider, { gameId: w.session.id, dayIndex: 1, vote: 'GUILTY' }, socket);
    assert.equal(reply.ok, false);
    assert.equal(reply.code, 'NOT_IN_SESSION');
    assert.equal(w.session.tribunal.votes.size, 0);
});
