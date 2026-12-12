'use strict';

// 금지어 파일, DB 켜진 금지어를 메모리에 들고 채팅 가리기·닉네임 검사에 씀
// index.js 시작 때·내부 API reload 때 다시 읽음, 판 채팅·가입·닉네임 변경이 부름 (목록 비면 아무것도 안 막음)

// 단어 하나 최대 길이·목록 최대 수 (메모리·검사 시간 상한)
const MAX_WORD_LENGTH = 100;
const MAX_WORDS = 5000;

const defaultDb = () => require('../../repositories/common/db');

// 지금 들고 있는 단어: 원래 모양(raw, 닉네임 검사) + 견주기 모양(pattern, 채팅 가리기)
let words = Object.freeze([]);

// 비교용으로 다듬기: 소문자 + 앞뒤 공백 빼기
const normalizeWord = (value) => String(value ?? '').trim().toLowerCase();

// 견주기에서 없는 셈 치는 글자: 폭 없는 글자·이모지 잇개(ZWJ)·변형 선택자·한글 채움 글자 등 (원문엔 그대로 남김)
const IGNORABLE = /\p{Default_Ignorable_Code_Point}/u;
// 사이 글자: 공백과 흔한 사이 기호 (한 글자씩 띄운 꼴에서만 건너뜀)
const GAP = /[\s.,\-_*~·^]/u;
const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

// 글 → 견주기 낱글자 목록 (원문 자리 그대로 들고 감)
// 보이는 글자 한 덩이씩 NFKC(전각→반각, 조합 자모→음절)+소문자, 사이 글자는 따로 표시
// 예: '시 발' → [{ ch:'시', token:0, from:0, length:1 }, { ch:'발', token:1, from:2, length:1 }]
const toLetters = (text) => {
    const letters = [];
    const tokenSizes = [0];
    for (const { segment, index } of graphemes.segment(text)) {
        for (const ch of segment.normalize('NFKC').toLowerCase()) {
            if (IGNORABLE.test(ch)) continue;
            if (GAP.test(ch)) {
                if (tokenSizes.at(-1) > 0) tokenSizes.push(0);
                continue;
            }
            const token = tokenSizes.length - 1;
            tokenSizes[token] += 1;
            letters.push({ ch, token, from: index, length: segment.length });
        }
    }
    // 글자마다 "자기 낱말이 한 글자뿐인지" (한 글자씩 띄운 꼴 찾기용)
    return letters.map((letter) => ({ ...letter, alone: tokenSizes[letter.token] === 1 }));
};

// 금지어 → 견주기 모양 (글과 같은 다듬기), 관리자가 넣은 공백 자리는 글에서도 띄어도 됨
// 예: '미친 놈' → { chars:['미','친','놈'], gapAfter: Set{1} }
const toPattern = (word) => {
    const letters = toLetters(word);
    const gapAfter = new Set();
    for (let i = 1; i < letters.length; i += 1) {
        if (letters[i].token !== letters[i - 1].token) gapAfter.add(i - 1);
    }
    return { chars: letters.map((letter) => letter.ch), gapAfter };
};

// 단어 배열 → 저장 모양 (빈 것·긴 것·겹친 것·견줄 글자 없는 것 빼기)
const prepareWords = (list) => {
    const unique = new Map();
    for (const raw of list) {
        const word = normalizeWord(raw);
        if (!word || word.length > MAX_WORD_LENGTH || unique.has(word)) continue;
        const pattern = toPattern(word);
        if (pattern.chars.length === 0) continue;
        unique.set(word, Object.freeze({ raw: word, pattern }));
        if (unique.size >= MAX_WORDS) break;
    }
    return Object.freeze([...unique.values()]);
};

// DB에서 다시 읽기 (실패하면 있던 목록 그대로 두고 던짐)
const reloadBannedWords = async ({ db = defaultDb() } = {}) => {
    const rows = await db.BannedWord.findAll({ where: { is_active: true }, attributes: ['word'], limit: MAX_WORDS });
    words = prepareWords(rows.map((row) => (typeof row.get === 'function' ? row.get('word') : row.word)));
    return { count: words.length };
};

const getBannedWordCount = () => words.length;

// start 자리부터 금지어가 맞는지
// 붙여 쓴 꼴: 사이 글자는 금지어 자체에 공백이 있던 자리에서만 건너뜀
// 띄운 꼴: 맞은 글자가 모두 한 글자짜리 낱말일 때만 (예: '시 발' O, '몇 시 발표' X → 멀쩡한 말 안 가림)
const matchesAt = (letters, start, { chars, gapAfter }) => {
    let tight = true;
    let spaced = true;
    for (let k = 0; k < chars.length; k += 1) {
        const letter = letters[start + k];
        if (letter.ch !== chars[k]) return false;
        if (k > 0 && letter.token !== letters[start + k - 1].token && !gapAfter.has(k - 1)) tight = false;
        if (!letter.alone) spaced = false;
    }
    return tight || spaced;
};

// 채팅 가리기: 금지어로 맞은 글자 덩이를 같은 길이 *로 (대소문자·전각·폭 없는 글자·한 글자씩 띄우기 안 가림)
// 원문 길이·다른 글자(공백·기호·이모지)는 그대로, 목록 비면 그대로
// 예: '너 바 보야' + ['바보'] → 그대로('보야'가 한 낱말), '너 바.보' → '너 *.*'
const maskBannedWords = (text) => {
    if (typeof text !== 'string' || text.length === 0 || words.length === 0) return text;
    const letters = toLetters(text);
    const compact = letters.map((letter) => letter.ch).join('');
    const masked = new Map();
    for (const { pattern } of words) {
        // 빨리 거르기: 사이 글자 뺀 글에 없으면 어느 꼴로도 안 맞음
        if (!compact.includes(pattern.chars.join(''))) continue;
        for (let start = 0; start + pattern.chars.length <= letters.length; start += 1) {
            if (!matchesAt(letters, start, pattern)) continue;
            for (let k = 0; k < pattern.chars.length; k += 1) {
                const { from, length } = letters[start + k];
                masked.set(from, length);
            }
        }
    }
    if (masked.size === 0) return text;
    let out = '';
    let at = 0;
    for (const [from, length] of [...masked].sort((a, b) => a[0] - b[0])) {
        out += text.slice(at, from) + '*'.repeat(length);
        at = from + length;
    }
    return out + text.slice(at);
};

// 닉네임 검사: 공백 빼고 소문자로 금지어가 들어 있는지 (목록 비면 늘 false)
const containsBannedWord = (text) => {
    if (typeof text !== 'string' || text.length === 0 || words.length === 0) return false;
    const compact = text.replace(/\s+/g, '').toLowerCase();
    return words.some(({ raw }) => compact.includes(raw.replace(/\s+/g, '')));
};

// 시험용: 목록 바로 넣기
const __setWordsForTests = (list = []) => { words = prepareWords(list); };

// 다른 Node가 다시 읽었다는 방송·60초 안전망·Redis 살아남 때 다시 읽음 (reloadSync.js, 내보낸 함수로 불러 시험 갈아끼우기 먹게)
require('./reloadSync').registerReloadable('bannedWords', () => module.exports.reloadBannedWords());

module.exports = {
    MAX_WORD_LENGTH,
    MAX_WORDS,
    reloadBannedWords,
    getBannedWordCount,
    maskBannedWords,
    containsBannedWord,
    __setWordsForTests,
};
