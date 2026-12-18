'use strict';

// 채팅 기록 정리 파일, 보낸 지 30일 지난 chat_logs 줄을 5,000줄씩 나눠 지움 (한 번에 다 지우면 표 잠금·복제 지연)
// index.js가 관리자 켜짐과 상관없이 startChatLogRetention 한 번, Node 여럿이면 Redis 잠금 잡은 하나만 (Redis 없으면 그냥 돎, 지우기만이라 겹쳐도 결과 같음)
const { QueryTypes } = require('sequelize');

const RETENTION_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;
// 한 번에 지울 줄 수 · 사이 쉼 · 한 번 실행에 최대 묶음 수 (100만 줄, 남으면 다음 실행)
const CHUNK = 5000;
const PAUSE_MS = 200;
const MAX_ROUNDS = 200;
// 1시간마다 (켠 뒤 1분에 처음 한 번, 자주 다시 켜도 거르지 않게), 잠금은 다음 차례 전에 풀림
const INTERVAL_MS = 60 * 60 * 1000;
const FIRST_DELAY_MS = 60 * 1000;
const LOCK_MS = 50 * 60 * 1000;
const LOCK_NAME = 'chatlog-purge';

const defaultDb = () => require('../../repositories/common/db');
const defaultCluster = () => require('../../cluster');
const realSleep = (ms) => new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    timer.unref?.();
});

// 시각 → SQL에 넣을 UTC 글자, 1/1000초까지 (Date를 그대로 넣으면 서버 컴퓨터 시간대로 바뀜, 한국 PC면 9시간 일찍 지움)
// 예) 2026-11-17T03:00:00.000Z → '2026-11-17 03:00:00.000'
const toUtcSqlText = (date) => date.toISOString().slice(0, 23).replace('T', ' ');

// DELETE 결과 → 지운 줄 수 (방언마다 모양이 달라 둘 다 봄)
const affectedOf = (result) => {
    if (typeof result === 'number') return result;
    const head = Array.isArray(result) ? result[0] : result;
    return Number(head?.affectedRows ?? 0) || 0;
};

// 기준 시각보다 오래된 줄을 나눠 지움 → { deleted, rounds, done, cutoff }
// done=false면 MAX_ROUNDS에 걸려 남은 것이 있음 (다음 실행이 이어 지움)
const purgeExpiredChatLogs = async ({
    db = defaultDb(), now = () => new Date(), days = RETENTION_DAYS, chunk = CHUNK, maxRounds = MAX_ROUNDS, pauseMs = PAUSE_MS, sleep = realSleep,
} = {}) => {
    if (!Number.isInteger(days) || days < 1) throw new Error('days는 1 이상의 정수여야 합니다.');
    if (!Number.isInteger(chunk) || chunk < 1) throw new Error('chunk는 1 이상의 정수여야 합니다.');
    const cutoff = new Date(now().getTime() - days * DAY_MS);
    let deleted = 0;
    let rounds = 0;
    while (rounds < maxRounds) {
        const result = await db.sequelize.query(
            'DELETE FROM chat_logs WHERE sent_at < :cutoff ORDER BY sent_at, id LIMIT :chunk',
            { replacements: { cutoff: toUtcSqlText(cutoff), chunk }, type: QueryTypes.BULKDELETE },
        );
        rounds += 1;
        const n = affectedOf(result);
        deleted += n;
        if (n < chunk) return { deleted, rounds, done: true, cutoff: cutoff.toISOString() };
        await sleep(pauseMs);
    }
    return { deleted, rounds, done: false, cutoff: cutoff.toISOString() };
};

// 이번 차례를 이 Node가 맡는지: Redis 나눠 쓰면 잠금 잡은 하나만, 아니면 그냥 맡음
const claimTurn = async (cluster) => {
    if (!cluster.isShared()) return true;
    const key = cluster.directory.keys().lock(LOCK_NAME);
    return (await cluster.directory.write(key, cluster.serverId(), { ttlMs: LOCK_MS, nx: true })) === true;
};

let running = false;

// 한 번 실행 → { ran, deleted, done } (같은 Node에서 겹치면 건너뜀)
const runChatLogRetention = async ({ cluster = defaultCluster(), ...options } = {}) => {
    if (running) return { ran: false, deleted: 0, done: false };
    running = true;
    try {
        if (!(await claimTurn(cluster))) return { ran: false, deleted: 0, done: false };
        const { deleted, done } = await purgeExpiredChatLogs(options);
        return { ran: true, deleted, done };
    } finally {
        running = false;
    }
};

// 켜기: 1분 뒤 처음, 그 뒤 1시간마다 (서버 끄는 걸 막지 않게 unref), 실패는 경고만 → 멈추는 함수
const startChatLogRetention = ({ intervalMs = INTERVAL_MS, firstDelayMs = FIRST_DELAY_MS, run = runChatLogRetention, log = console } = {}) => {
    const tick = () => run().catch((error) => {
        log.warn('[채팅 기록] 30일 지난 줄 지우기 실패 —', error?.name ?? 'Error');
    });
    const first = setTimeout(tick, firstDelayMs);
    first.unref?.();
    const timer = setInterval(tick, intervalMs);
    timer.unref?.();
    return () => {
        clearTimeout(first);
        clearInterval(timer);
    };
};

module.exports = {
    RETENTION_DAYS, CHUNK, MAX_ROUNDS, INTERVAL_MS, LOCK_MS, LOCK_NAME,
    purgeExpiredChatLogs, runChatLogRetention, startChatLogRetention, toUtcSqlText,
};
