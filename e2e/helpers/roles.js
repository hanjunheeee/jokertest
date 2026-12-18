'use strict';

// 정원별 추천 역할 구성 파일 (2026-12-05 사용자 결정, CLAUDE.md 3번), 방을 구성 칸 없이 만들면 서버가 이 구성을 미리 넣음
// 판 시험이 "자동 구성대로 직업 고정"·구성 수 확인에 씀 — 서버 표(game-core/core/rules/roleComposition.js)를 가져오지 않고 결정 글대로 따로 적음 (서버가 어긋나면 시험이 잡게)

// 귀족(시민)은 남는 자리
// 5명 광1 의1 귀3 / 6명 광1 의1 경1 귀3 / 7명 광1 의1 경1 마1 귀3 / 8명 광2 의2 경1 마1 귀2 / 9명 광2 의2 경2 마1 귀2 / 10명 광2 의2 경2 마2 귀2
const RECOMMENDED_ROLE_COUNTS = Object.freeze({
    5: Object.freeze({ JOKER: 1, DOCTOR: 1, GUARD: 0, WITCH_HUNTER: 0 }),
    6: Object.freeze({ JOKER: 1, DOCTOR: 1, GUARD: 1, WITCH_HUNTER: 0 }),
    7: Object.freeze({ JOKER: 1, DOCTOR: 1, GUARD: 1, WITCH_HUNTER: 1 }),
    8: Object.freeze({ JOKER: 2, DOCTOR: 2, GUARD: 1, WITCH_HUNTER: 1 }),
    9: Object.freeze({ JOKER: 2, DOCTOR: 2, GUARD: 2, WITCH_HUNTER: 1 }),
    10: Object.freeze({ JOKER: 2, DOCTOR: 2, GUARD: 2, WITCH_HUNTER: 2 }),
});

const SPECIAL_ORDER = Object.freeze(['JOKER', 'DOCTOR', 'GUARD', 'WITCH_HUNTER']);

/**
 * n명 판 추천 구성 (시민 칸 포함 사본)
 * @example recommendedCounts(6) // { JOKER: 1, DOCTOR: 1, GUARD: 1, WITCH_HUNTER: 0, CITIZEN: 3 }
 */
function recommendedCounts(n) {
    const base = RECOMMENDED_ROLE_COUNTS[n];
    if (!base) throw new Error(`추천 구성 없는 인원: ${n} (5~10명)`);
    const special = SPECIAL_ORDER.reduce((sum, r) => sum + base[r], 0);
    return { ...base, CITIZEN: n - special };
}

/**
 * n명 판 특수 직업 줄 (광대 → 의사 → 경비원 → 마녀사냥꾼 차례, 시민 빼고)
 * @example recommendedSpecials(8) // ['JOKER','JOKER','DOCTOR','DOCTOR','GUARD','WITCH_HUNTER']
 */
function recommendedSpecials(n) {
    const c = recommendedCounts(n);
    return SPECIAL_ORDER.flatMap((r) => Array(c[r]).fill(r));
}

/**
 * n명 판 직업 전부 (특수 직업 + 남는 자리 시민), 길이 n
 * @example recommendedRoleList(5) // ['JOKER','DOCTOR','CITIZEN','CITIZEN','CITIZEN']
 */
function recommendedRoleList(n) {
    const list = recommendedSpecials(n);
    return [...list, ...Array(n - list.length).fill('CITIZEN')];
}

/** n명 판 추천 광대 수 (5~7명 1, 8~10명 2) */
const recommendedJokers = (n) => recommendedCounts(n).JOKER;

module.exports = { RECOMMENDED_ROLE_COUNTS, recommendedCounts, recommendedSpecials, recommendedRoleList, recommendedJokers };
