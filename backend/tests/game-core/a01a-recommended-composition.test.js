'use strict';

// 정원별 추천 구성·구성 방식 하나로 합침 시험 (2026-12-05 사용자 결정)
// 추천 표 6칸, 자동 요청 → 추천 구성(직접 모양)으로 바뀜(방 만들기·설정 바꾸기), 직접 지정 한도(역할별 2명·광대 1명 이상·합 ≤ 정원·귀족 = 남는 자리), 시작 필요 인원 = 정원
// 돌리기: node --test tests/game-core/a01a-recommended-composition.test.js
const test = require('node:test');
const assert = require('node:assert/strict');

const {
    RECOMMENDED_ROLE_COUNTS,
    getRecommendedRoleCounts,
    validateCreateRoomRoleComposition,
    resolveRoleComposition,
} = require('../../game-core/core/rules/roleComposition');
const { validateCreateRoomPayload } = require('../../validations/room/create');
const { validateUpdateRoomSettingsPayload } = require('../../validations/room/updateSettings');
const { getRequiredPlayers } = require('../../socket/matchmaking/core/config');

// 정원 → 추천 구성 (사용자 결정 표 그대로)
const TABLE = [
    [5, { JOKER: 1, DOCTOR: 1, GUARD: 0, WITCH_HUNTER: 0 }, 3],
    [6, { JOKER: 1, DOCTOR: 1, GUARD: 1, WITCH_HUNTER: 0 }, 3],
    [7, { JOKER: 1, DOCTOR: 1, GUARD: 1, WITCH_HUNTER: 1 }, 3],
    [8, { JOKER: 2, DOCTOR: 2, GUARD: 1, WITCH_HUNTER: 1 }, 2],
    [9, { JOKER: 2, DOCTOR: 2, GUARD: 2, WITCH_HUNTER: 1 }, 2],
    [10, { JOKER: 2, DOCTOR: 2, GUARD: 2, WITCH_HUNTER: 2 }, 2],
];

// 방 만들기와 같은 차례로 검사: 칸 값 → 역할 구성
function checkCreate(payload) {
    const values = validateCreateRoomPayload(payload);
    if (!values.ok) return values;
    const composition = validateCreateRoomRoleComposition(payload, values.value.settings);
    if (!composition.ok) return composition;
    return { ok: true, settings: { ...values.value.settings, ...composition.value } };
}

// 방 만들기 값 (구성 방식 안 보냄 = 옛 자동 요청)
const createPayload = (overrides = {}) => ({
    accessType: 'open',
    maxPlayers: 10,
    jokerCount: 1,
    dayDiscussionTime: 60,
    dayVoteTime: 60,
    nightActionTime: 60,
    ...overrides,
});

// 설정 바꾸기 값
const updatePayload = (overrides = {}) => ({
    roomId: 'room-1',
    requestId: 'req-1',
    expectedSettingsVersion: 1,
    ...createPayload(overrides),
});

// 직접 지정 값 (빠진 역할은 0, 광대 칸은 roleCounts.JOKER와 맞춤)
const custom = (maxPlayers, roleCounts) => {
    const counts = { JOKER: 0, DOCTOR: 0, GUARD: 0, WITCH_HUNTER: 0, ...roleCounts };
    return createPayload({ maxPlayers, jokerCount: Math.max(counts.JOKER, 1), roleCompositionMode: 'custom', roleCounts: counts });
};

// ── 추천 표 ──
for (const [maxPlayers, expected, citizens] of TABLE) {
    test(`추천 구성 정원 ${maxPlayers} → ${JSON.stringify(expected)}, 귀족 ${citizens}명`, () => {
        assert.deepEqual(getRecommendedRoleCounts(maxPlayers), expected);
        assert.deepEqual(RECOMMENDED_ROLE_COUNTS[maxPlayers], expected);
        // 시작 때 남는 자리는 전부 귀족(시민)
        const resolved = resolveRoleComposition({ roleCompositionMode: 'custom', jokerCount: expected.JOKER, roleCounts: expected }, maxPlayers);
        assert.equal(resolved.ok, true, resolved.reason);
        assert.deepEqual(resolved.composition, { ...expected, CITIZEN: citizens });
    });
}

test('추천 구성: 표 밖 인원(4·11) → null, 돌려준 값을 고쳐도 표는 그대로', () => {
    assert.equal(getRecommendedRoleCounts(4), null);
    assert.equal(getRecommendedRoleCounts(11), null);
    const copy = getRecommendedRoleCounts(5);
    copy.JOKER = 2;
    assert.equal(getRecommendedRoleCounts(5).JOKER, 1);
});

// ── 자동 요청 → 추천 구성 (방 만들기) ──
for (const [maxPlayers, expected] of TABLE) {
    test(`방 만들기 정원 ${maxPlayers} 구성 방식 안 보냄(광대 1) → 직접 + 추천 구성, 광대 칸도 추천 값 ${expected.JOKER}`, () => {
        const r = checkCreate(createPayload({ maxPlayers, jokerCount: 1 }));
        assert.equal(r.ok, true, r.message);
        assert.equal(r.settings.roleCompositionMode, 'custom');
        assert.deepEqual(r.settings.roleCounts, expected);
        assert.equal(r.settings.jokerCount, expected.JOKER);
    });
}

test('방 만들기 roleCompositionMode:"auto" + 광대 2, 정원 6 → 추천 구성(광대 1)으로 덮음', () => {
    const r = checkCreate(createPayload({ maxPlayers: 6, jokerCount: 2, roleCompositionMode: 'auto' }));
    assert.equal(r.ok, true, r.message);
    assert.equal(r.settings.roleCompositionMode, 'custom');
    assert.deepEqual(r.settings.roleCounts, TABLE[1][1]);
    assert.equal(r.settings.jokerCount, 1);
});

test('방 만들기 자동인데 roleCounts 보냄 → "자동 구성에서는 역할별 인원을 지정할 수 없습니다."', () => {
    const r = checkCreate(createPayload({ roleCompositionMode: 'auto', roleCounts: { JOKER: 1, DOCTOR: 0, GUARD: 0, WITCH_HUNTER: 0 } }));
    assert.equal(r.ok, false);
    assert.equal(r.message, '자동 구성에서는 역할별 인원을 지정할 수 없습니다.');
});

// ── 자동 요청 → 추천 구성 (설정 바꾸기) ──
for (const [maxPlayers, expected] of TABLE) {
    test(`설정 바꾸기 정원 ${maxPlayers} 구성 방식 안 보냄 → 저장할 설정이 직접 + 추천 구성`, () => {
        const r = validateUpdateRoomSettingsPayload(updatePayload({ maxPlayers, jokerCount: 1 }));
        assert.equal(r.ok, true, r.message);
        assert.equal(r.value.settings.roleCompositionMode, 'custom');
        assert.deepEqual(r.value.settings.roleCounts, expected);
        assert.equal(r.value.settings.jokerCount, expected.JOKER);
    });
}

test('설정 바꾸기 직접 지정은 추천 구성으로 안 바뀜 (정원 8, J1D0G0W0 그대로)', () => {
    const r = validateUpdateRoomSettingsPayload(updatePayload({
        maxPlayers: 8, jokerCount: 1, roleCompositionMode: 'custom', roleCounts: { JOKER: 1, DOCTOR: 0, GUARD: 0, WITCH_HUNTER: 0 },
    }));
    assert.equal(r.ok, true, r.message);
    assert.deepEqual(r.value.settings.roleCounts, { JOKER: 1, DOCTOR: 0, GUARD: 0, WITCH_HUNTER: 0 });
    assert.equal(r.value.settings.jokerCount, 1);
});

// ── 직접 지정 한도 ──
for (const role of ['JOKER', 'DOCTOR', 'GUARD', 'WITCH_HUNTER']) {
    test(`직접 지정 정원 10 ${role} 2명 → 통과, 3명 → "역할별 인원은 최대 2명까지…"`, () => {
        const two = checkCreate(custom(10, { JOKER: 1, [role]: 2 }));
        assert.equal(two.ok, true, two.message);
        assert.equal(two.settings.roleCounts[role], 2);
        // 역할 구성 규칙만 보면 한도 문구, 방 만들기 전체로도 거절 (광대 3은 광대 칸 허용 값 [1,2]에서 먼저 막힘)
        const payload = custom(10, { JOKER: 1, [role]: 3 });
        const three = validateCreateRoomRoleComposition(payload, { maxPlayers: 10, jokerCount: payload.roleCounts.JOKER });
        assert.equal(three.ok, false);
        assert.match(three.message, /^역할별 인원은 최대 2명까지/);
        assert.equal(checkCreate(payload).ok, false);
    });
}

test('직접 지정 광대 0 → "광대는 최소 1명이어야 합니다."', () => {
    const r = checkCreate(custom(7, { JOKER: 0, DOCTOR: 1 }));
    assert.equal(r.ok, false);
    assert.equal(r.message, '광대는 최소 1명이어야 합니다.');
});

test('직접 지정 합 = 정원 → 통과(귀족 0명), 합 > 정원 → "지정한 역할 인원의 합이 최대 플레이어 수를 넘습니다."', () => {
    const full = checkCreate(custom(6, { JOKER: 2, DOCTOR: 2, GUARD: 1, WITCH_HUNTER: 1 }));
    assert.equal(full.ok, true, full.message);
    const over = checkCreate(custom(6, { JOKER: 2, DOCTOR: 2, GUARD: 2, WITCH_HUNTER: 1 }));
    assert.equal(over.ok, false);
    assert.equal(over.message, '지정한 역할 인원의 합이 최대 플레이어 수를 넘습니다.');
});

test('직접 지정 귀족 = 남는 자리 (정원 9, J1D2G0W1 → 귀족 5명, 귀족은 상한 없음)', () => {
    const counts = { JOKER: 1, DOCTOR: 2, GUARD: 0, WITCH_HUNTER: 1 };
    const created = checkCreate(custom(9, counts));
    assert.equal(created.ok, true, created.message);
    const resolved = resolveRoleComposition(created.settings, 9);
    assert.equal(resolved.ok, true, resolved.reason);
    assert.deepEqual(resolved.composition, { ...counts, CITIZEN: 5 });
});

// ── 시작 필요 인원 = 정원 ──
test('시작 필요 인원: 정원 5~10이면 정원 그대로, 정원 모르면 5', () => {
    for (const [maxPlayers] of TABLE) assert.equal(getRequiredPlayers(maxPlayers), maxPlayers);
    assert.equal(getRequiredPlayers(), 5);
    assert.equal(getRequiredPlayers(null), 5);
});
