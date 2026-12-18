// 끊긴 동안 추방 안내 파일
// 추방된 사람이 room_kicked를 못 받았을 때(끊김·반쯤 끊긴 연결) 잠깐 기억해 두었다가, 다시 붙어 방 확인·방 목록에 오면 알려 줌 (화면이 띄웠다고 알릴 때까지, 화면은 같은 추방을 한 번만 띄움)
// room/host.js가 적고(remember)·room_kicked 답(ack)에 지움(consume), room/reconnect.js·room/lobbyEntry.js가 읽기만 하고(peek) 화면이 kick_notice_seen으로 알리면 지움, 자리 잡는 곳이 지움(forget)
// 서버 한 대(Redis 없음)면 이 Node 메모리, 여러 대면 Redis kicked:<uuid> 키 → 다른 Node로 다시 붙어도 받음
const { randomUUID } = require('node:crypto')
const cluster = require('../../../cluster')

// 기억 기한 10분 (Redis 키 수명과 같음), 지나면 안 알림
const KICK_NOTICE_TTL_MS = cluster.TTL.kicked
// 메모리 칸이 이만큼 넘으면 지난 것 치움
const SWEEP_AT = 1000

// uuid → { notice, expiresAt }: Redis에 아직 못 쓴(단일 모드·Redis 죽음·쓰는 중) 것만, 쓰고 나면 지움 (두 곳에 남아 두 번 알리지 않게)
const local = new Map()

const keyOf = (uuid) => cluster.directory.keys().kicked(uuid)
const seatKeyOf = (uuid) => cluster.directory.keys().kickseat(uuid)

// 안내 값 모양 확인 (Redis에서 읽은 값도 이걸로 거름)
function isNotice(value) {
    return value !== null && typeof value === 'object'
        && typeof value.id === 'string' && typeof value.roomId === 'string'
        && typeof value.roomInstanceId === 'string'
}

// 지난 메모리 칸 치우기
function sweep(now) {
    if (local.size < SWEEP_AT) return
    for (const [uuid, entry] of local) if (entry.expiresAt <= now) local.delete(uuid)
}

// 이 사람 메모리 칸 (지났으면 지우고 null)
function readLocal(uuid) {
    const entry = local.get(uuid)
    if (!entry) return null
    if (entry.expiresAt <= Date.now()) {
        local.delete(uuid)
        return null
    }
    return entry
}

// Redis 값 하나 지우기 (값이 그대로일 때만 → 그사이 새로 적힌 다른 추방 안내는 안 지움), 실패는 무시
function removeShared(uuid, notice) {
    if (!cluster.isEnabled()) return Promise.resolve(false)
    return cluster.directory.removeIfValue(keyOf(uuid), notice).catch(() => false)
}

// Redis 안내 읽기 → 안내 값 | null (못 읽거나 모양 틀리면 null)
async function readShared(uuid) {
    const { available, value } = await cluster.directory.read(keyOf(uuid))
    return available && isNotice(value) ? value : null
}

// 앉은 뒤 안내인지: 앉은 표시(kickseat:<uuid>)보다 먼저 추방된 안내는 낡음 (다른 Node가 늦게 쓴 옛 방 안내)
// 앉는 곳·추방하는 곳이 같은 방 Node라 같은 시계로 비교함, 표시를 못 읽으면 그냥 믿음
async function isAfterSeat(uuid, notice) {
    const { available, value } = await cluster.directory.read(seatKeyOf(uuid))
    if (!available || !Number.isFinite(value?.at)) return true
    return Number.isFinite(notice.kickedAt) && notice.kickedAt >= value.at
}

// Redis에서 읽기만 (안 지움), 앉은 뒤 것이 아니면 낡은 안내라 지우고 null
async function peekShared(uuid) {
    const notice = await readShared(uuid)
    if (!notice) return null
    if (await isAfterSeat(uuid, notice)) return notice
    await removeShared(uuid, notice)
    return null
}

// 추방 기억 (같은 사람의 앞 안내는 덮어씀 → 마지막 방 것 하나만)
// event = room_kicked 값 { roomId, roomInstanceId, bootEpoch, targetMembershipId } → 적은 안내 값
// 예: { id:'…', roomId:'r1', roomInstanceId:'r1', bootEpoch:'b1', targetMembershipId:'m-3', kickedAt: 1800000000000 }
function rememberKickNotice(uuid, event) {
    if (typeof uuid !== 'string' || uuid.length === 0 || !event) return null
    const now = Date.now()
    const notice = {
        id: randomUUID(),
        roomId: event.roomId,
        roomInstanceId: event.roomInstanceId,
        bootEpoch: event.bootEpoch ?? null,
        targetMembershipId: event.targetMembershipId ?? null,
        kickedAt: now,
    }
    sweep(now)
    const entry = { notice, expiresAt: now + KICK_NOTICE_TTL_MS }
    local.set(uuid, entry)
    // 여러 대면 Redis에도 (써지면 메모리 칸 지움, 못 쓰면 메모리로만 기억)
    if (cluster.isEnabled()) {
        cluster.directory.write(keyOf(uuid), notice, { ttlMs: KICK_NOTICE_TTL_MS })
            .then((ok) => { if (ok && local.get(uuid) === entry) local.delete(uuid) })
            .catch(() => {})
    }
    return notice
}

// 읽기만 (안 지움) → done(안내 값 | null), 화면이 받았다고 알려야(kick_notice_seen) 지움 → 답을 잃어도 다음 확인에 또 옴
// Node끼리 못 나눠 쓰면(단일 모드·Redis 죽음) 메모리만 보고 바로 부름 (단일 모드 답은 예전처럼 같은 차례), 나눠 쓰면 Redis·앉은 표시 읽은 뒤 부름
function peekKickNotice(uuid, done) {
    const entry = readLocal(uuid)
    if (!cluster.isShared()) {
        done(entry ? entry.notice : null)
        return
    }
    const find = entry
        ? isAfterSeat(uuid, entry.notice).then((fresh) => {
            if (fresh) return entry.notice
            if (local.get(uuid) === entry) local.delete(uuid)
            return null
        })
        : peekShared(uuid)
    find
        .then((notice) => notice, () => null)
        .then(done)
        .catch((err) => console.error('[추방 안내 읽기 실패]', err))
}

// 화면이 room_kicked를 받았다고 답함 → 그 안내만 지움 (다시 붙어 또 뜨지 않게)
function consumeKickNotice(uuid, notice) {
    if (!isNotice(notice)) return
    if (local.get(uuid)?.notice.id === notice.id) local.delete(uuid)
    removeShared(uuid, notice)
}

// 화면이 방 확인·방 목록 답의 안내를 띄웠다고 알림 (kick_notice_seen { id }) → 그 id 안내만 지움
// uuid는 서버가 소켓 인증에서 꺼낸 값이라 남의 안내는 못 지움, 모양 틀리면 무시
// 예: handleKickNoticeSeen('u1', { id: '…' }) → 끝나면 풀리는 Promise (시험이 기다림)
const NOTICE_ID_MAX = 100
async function handleKickNoticeSeen(uuid, payload) {
    const id = payload?.id
    if (typeof uuid !== 'string' || typeof id !== 'string' || id.length === 0 || id.length > NOTICE_ID_MAX) return
    if (local.get(uuid)?.notice.id === id) local.delete(uuid)
    if (!cluster.isEnabled()) return
    try {
        const shared = await readShared(uuid)
        if (shared?.id === id) await removeShared(uuid, shared)
    } catch (err) {
        console.error('[추방 안내 지우기 실패]', err)
    }
}

// 어느 방에든 다시 앉음 → 옛 추방 안내 버림 (나중에 엉뚱하게 뜨지 않게)
// 여러 대면 앉은 표시도 남김 → 다른 Node가 늦게 쓴 옛 안내도 읽을 때 버림 (markSeat: false = 이미 앉아 있음 확인이라 표시 안 함)
function forgetKickNotice(uuid, { markSeat = true } = {}) {
    local.delete(uuid)
    if (!cluster.isEnabled()) return
    if (markSeat) {
        cluster.directory.write(seatKeyOf(uuid), { at: Date.now() }, { ttlMs: KICK_NOTICE_TTL_MS }).catch(() => {})
    }
    readShared(uuid)
        .then((notice) => (notice ? removeShared(uuid, notice) : false))
        .catch(() => {})
}

// 시험용: 메모리 칸 비우기
function __resetKickNoticesForTests() {
    local.clear()
}

module.exports = {
    KICK_NOTICE_TTL_MS,
    rememberKickNotice,
    peekKickNotice,
    consumeKickNotice,
    handleKickNoticeSeen,
    forgetKickNotice,
    __resetKickNoticesForTests,
}
