'use strict';

// 금지어 가리기 순수 시험: 폭 없는 글자·전각·한 글자씩 띄우기로 피하기, 멀쩡한 말 안 가림, 원문 길이·다른 글자 그대로
// 목록 A06-B-108~113, 돌리기: node --env-file=.env.test --test tests/unit/a06-banned-word-mask.test.js
const test = require('node:test');
const assert = require('node:assert/strict');

const bannedWords = require('../../services/ops/bannedWords');

// 흔히 넣을 금지어 (관리자 화면에서 넣는 모양 그대로)
const COMMON = ['시발', '씨발', '병신', '개새끼', '미친놈', '존나', '지랄', '바보', 'fuck'];

test.beforeEach(() => bannedWords.__setWordsForTests(COMMON));
test.after(() => bannedWords.__setWordsForTests([]));

// 가린 글이 원문과 길이가 같은지도 같이 봄 (자리 어긋나면 다른 글자가 가려짐)
const expectMask = (text, expected) => {
    const masked = bannedWords.maskBannedWords(text);
    assert.equal(masked, expected, JSON.stringify(text));
    assert.equal(masked.length, text.length, `길이 바뀜: ${JSON.stringify(text)}`);
};

// 12-12 실제로 써 보기: 폭 없는 글자·전각으로 쓰면 원문이 그대로 감 (대문자만 가려졌음)
test('A06-B-108 붙여 쓴 꼴 피하기: 폭 없는 글자·이모지 잇개·변형 선택자·전각·대문자·조합형 자모 → 가림, 앞뒤 글자 그대로', () => {
    expectMask('너 바\u200b보야', '너 *\u200b*야'); // 폭 없는 공백: 그 글자는 남기고 양쪽만 가림
    expectMask('바\u200d보', '***'); // 잇개는 앞 글자 덩이에 붙어 같이 가려짐
    expectMask('바\ufe0f보!', '***!');
    expectMask('ＦＵＣＫ off', '**** off'); // 전각 대문자
    expectMask('ｆｕｃｋ', '****');
    expectMask('\u1109\u1175\u1107\u1161\u11af 해', '***** 해'); // 조합형 자모로 쓴 '시발' (화면엔 '시발'로 보임)
    expectMask('바\u3164보', '*\u3164*'); // 한글 채움 글자(빈칸처럼 보임): 그 글자는 남김
});

test('A06-B-109 한 글자씩 띄운 꼴: 공백·전각 공백·. - _ * 섞어도 가림, 띄운 기호는 그대로', () => {
    expectMask('너 바 보', '너 * *');
    expectMask('f.u.c.k', '*.*.*.*');
    expectMask('병_신 같은', '*_* 같은');
    expectMask('지\u3000랄 마', '*\u3000* 마');
    // 섞은 것: 전각 + 잇개 붙은 글자 + 점 + 공백
    expectMask('Ｆ.u\u200d.Ｃ k', '*.**.* *');
});

test('A06-B-110 이모지 사이 금지어 → 금지어만 가리고 이모지(잇개·변형 선택자 든 것)는 그대로', () => {
    expectMask('👨\u200d👩\u200d👧바보❤\ufe0f', '👨\u200d👩\u200d👧**❤\ufe0f');
});

// 띄운 글자를 건너뛰면 두 낱말에 걸쳐 우연히 맞을 수 있음 → 한 글자짜리 낱말이 이어질 때만 건너뜀
test('A06-B-111 흔한 문장에서 낱말에 걸친 우연한 맞음 → 안 가림', () => {
    const plain = [
        '몇 시 발표해?', // 시 + 발표
        '물 병 신경 써', // 병 + 신경
        '우리 집 개 새끼 낳았어', // 개 + 새끼
        '존 나가?', // 존 + 나가
        '오늘 바다 보러 가자',
        '자 지금 시작',
        '미 친구 놈들 왔어',
    ];
    for (const text of plain) expectMask(text, text);
});

test('A06-B-112 관리자가 넣은 낱말에 공백·전각·대문자 있어도 → 같은 다듬기로 견줌', () => {
    bannedWords.__setWordsForTests(['미친 놈', 'ＳＨＩＴ', '  Hello  ']);
    expectMask('미친놈아', '***아');
    expectMask('미친 놈아', '** *아'); // 낱말에 있던 공백 자리는 띄워도 됨
    expectMask('미 친 놈', '* * *');
    expectMask('Shit!', '****!');
    expectMask('HELLO', '*****');
    // 공백·기호만 있는 낱말은 견줄 글자가 없어 안 들어감 (모든 글을 가리지 않게)
    bannedWords.__setWordsForTests([' . ', '\u200b']);
    assert.equal(bannedWords.getBannedWordCount(), 0);
    expectMask('아무 글', '아무 글');
});

// 못 막는 것 (보이는 글자로 바꿔 쓰기): 지금 동작을 적어 둠, 막게 되면 이 시험을 바꿈
test('A06-B-113 못 막는 꼴: 낱자모로 풀어 쓰기·반만 띄우기·사이에 보이는 글자 넣기 → 안 가려짐', () => {
    for (const text of ['ㅅㅣㅂㅏㄹ', '개새 끼', 'f u ck', '바👍보', '바0보']) expectMask(text, text);
});
