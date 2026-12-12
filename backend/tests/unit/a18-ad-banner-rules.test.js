'use strict';

// 우리 배너 값 규칙 시험 — 그림은 파일 머리로 종류를 정하고(속인 파일·깨진 base64·빈 파일·64KB 넘음 거절), 링크는 https 주소만, 기간·이름 규칙, 지금 보이나 판정
// 목록 A18-B-057~066 (docs/게임_의도_2026-11-15/시험목록/A18-설정-배포-광고.md), DB 없음, 돌리기: node --env-file=.env.test --test tests/unit/a18-ad-banner-rules.test.js
const test = require('node:test');
const assert = require('node:assert/strict');

const { MAX_IMAGE_BYTES, sniffImageType, readImage, readLinkUrl, toNewRow } = require('../../admin/services/adBanners/manage');
const { isLive } = require('../../services/ops/adBanners');

// 1×1 PNG (진짜 그림)
const TINY_PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
const hex = (text) => Buffer.from(text.replace(/\s/g, ''), 'hex');
const b64 = (buffer) => buffer.toString('base64');

// 칸 이름 달린 400인지 → 예: rejects(() => readImage('x'), 'image')
const rejectsWith = (fn, field) => assert.throws(fn, (error) => {
    assert.equal(error.status, 400);
    assert.equal(error.code, 'INVALID_AD_BANNER');
    assert.equal(error.details.field, field);
    return true;
});

test('A18-B-057 진짜 그림 머리 png·jpg·gif(87a·89a)·webp → 그 종류로 알아봄, 화면이 보낸 이름과 상관없이 바이트로만', () => {
    assert.equal(readImage(TINY_PNG).type, 'image/png');
    assert.equal(sniffImageType(hex('ffd8ffe0 00104a46 49460001')), 'image/jpeg');
    assert.equal(sniffImageType(Buffer.from('GIF87a\x01\x00\x01\x00', 'latin1')), 'image/gif');
    assert.equal(sniffImageType(Buffer.from('GIF89a\x01\x00\x01\x00', 'latin1')), 'image/gif');
    assert.equal(sniffImageType(Buffer.concat([Buffer.from('RIFF'), hex('24000000'), Buffer.from('WEBPVP8 ')])), 'image/webp');
});

test('A18-B-058 png라고 속인 다른 파일(html·svg·스크립트·exe·머리만 반쯤 맞는 png·RIFF인데 WAVE) → image 칸 400', () => {
    const fakes = [
        Buffer.from('<!doctype html><script>alert(1)</script>'),
        Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>'),
        Buffer.from('<?xml version="1.0"?><svg/>'),
        Buffer.from('alert(document.cookie)'),
        Buffer.concat([Buffer.from('MZ'), Buffer.alloc(64)]),
        // png 머리 앞 4바이트만 (뒤가 다름)
        Buffer.concat([hex('89504e47'), Buffer.from('<html>')]),
        Buffer.concat([Buffer.from('RIFF'), hex('24000000'), Buffer.from('WAVEfmt ')]),
        // 앞에 공백 하나 붙인 진짜 png
        Buffer.concat([Buffer.from(' '), Buffer.from(TINY_PNG, 'base64')]),
    ];
    for (const fake of fakes) rejectsWith(() => readImage(b64(fake)), 'image');
});

test('A18-B-059 깨진 base64(모르는 글자·길이 어긋남·data: 주소째·줄 바꿈 섞임·숫자·객체) → image 칸 400', () => {
    const broken = [
        `${TINY_PNG.slice(0, 20)}!!${TINY_PNG.slice(22)}`,
        TINY_PNG.slice(0, -1),
        `data:image/png;base64,${TINY_PNG}`,
        `${TINY_PNG.slice(0, 40)}\n${TINY_PNG.slice(40)}`,
        12345,
        { base64: TINY_PNG },
        ['iVBO'],
    ];
    for (const value of broken) rejectsWith(() => readImage(value), 'image');
});

test('A18-B-060 빈 글자·없음·"===="(풀면 0바이트) → image 칸 400', () => {
    for (const value of ['', undefined, null, '====']) rejectsWith(() => readImage(value), 'image');
});

test('A18-B-061 크기 경계: png 머리 + 딱 64KB → 받음, 64KB + 1바이트 → 400, 1MB 글자 → 풀기 전에 400', () => {
    const exact = Buffer.alloc(MAX_IMAGE_BYTES);
    Buffer.from(TINY_PNG, 'base64').copy(exact);
    assert.equal(readImage(b64(exact)).bytes.length, MAX_IMAGE_BYTES);
    const over = Buffer.concat([exact, Buffer.alloc(1)]);
    rejectsWith(() => readImage(b64(over)), 'image');
    rejectsWith(() => readImage('A'.repeat(1024 * 1024)), 'image');
});

test('A18-B-062 나쁜 링크(javascript:·대소문자 섞음·앞 공백·data:·http:·//주소·ftp·아이디 붙은 주소·제어 글자·501자·https:// 만) → linkUrl 칸 400', () => {
    const bad = [
        'javascript:alert(1)',
        'JaVaScRiPt:alert(1)',
        ' https://example.com',
        '\tjavascript:alert(1)',
        'https://example.com/a b',
        'data:text/html,<script>alert(1)</script>',
        'http://example.com',
        '//evil.example',
        'ftp://example.com/file',
        'HTTPS://example.com',
        'https://good.example@evil.example/',
        'https://example.com/\u0000',
        'https://example.com/ ',
        `https://example.com/${'a'.repeat(500 - 'https://example.com/'.length + 1)}`,
        'https://',
        123,
        { href: 'https://example.com' },
    ];
    for (const value of bad) rejectsWith(() => readLinkUrl(value), 'linkUrl');
});

test('A18-B-063 좋은 링크 https 주소(쿼리·한글 경로·딱 500자) → 그대로, 비움(null·빈 글자) → null (눌러도 아무 일 없음)', () => {
    const exact = `https://example.com/${'a'.repeat(500 - 'https://example.com/'.length)}`;
    assert.equal(exact.length, 500);
    for (const value of ['https://example.com/event?from=banner', 'https://example.com/행사', exact]) assert.equal(readLinkUrl(value), value);
    assert.equal(readLinkUrl(null), null);
    assert.equal(readLinkUrl(''), null);
    assert.equal(readLinkUrl(undefined), null);
});

test('A18-B-064 이름: 앞뒤 공백은 지우고 저장, 공백만·41자·줄 바꿈·널 글자 → title 칸 400', () => {
    assert.equal(toNewRow({ title: '  겨울 행사  ', imageBase64: TINY_PNG }).title, '겨울 행사');
    for (const title of ['   ', 'ㄱ'.repeat(41), '줄\n바꿈', '널\u0000글자', undefined, 7]) {
        rejectsWith(() => toNewRow({ title, imageBase64: TINY_PNG }), 'title');
    }
});

test('A18-B-065 기간: 끝 = 시작·끝 < 시작 → endsAt 400, 날짜 아닌 글자·숫자 → 그 칸 400, 끝만·시작만 → 받음', () => {
    const base = { title: '행사', imageBase64: TINY_PNG };
    const at = '2026-12-20T00:00:00.000Z';
    rejectsWith(() => toNewRow({ ...base, startsAt: at, endsAt: at }), 'endsAt');
    rejectsWith(() => toNewRow({ ...base, startsAt: at, endsAt: '2026-12-19T23:59:59.000Z' }), 'endsAt');
    rejectsWith(() => toNewRow({ ...base, startsAt: '내일' }), 'startsAt');
    rejectsWith(() => toNewRow({ ...base, endsAt: 1765000000000 }), 'endsAt');
    assert.equal(toNewRow({ ...base, endsAt: at }).ends_at.toISOString(), at);
    assert.equal(toNewRow({ ...base, startsAt: at }).starts_at.toISOString(), at);
});

test('A18-B-066 지금 보이나: 꺼짐 → 아님, 시작 전 → 아님, 끝 시각 딱 그때 → 아님(끝남), 시작 시각 딱 그때 → 보임, 기간 없음 → 보임', () => {
    const now = Date.parse('2026-12-12T12:00:00.000Z');
    const row = (o) => ({ is_active: 1, starts_at: null, ends_at: null, ...o });
    assert.equal(isLive(row({ is_active: 0 }), now), false);
    assert.equal(isLive(row({ starts_at: new Date(now + 1) }), now), false);
    assert.equal(isLive(row({ ends_at: new Date(now) }), now), false);
    assert.equal(isLive(row({ starts_at: new Date(now), ends_at: new Date(now + 1) }), now), true);
    assert.equal(isLive(row({}), now), true);
});
