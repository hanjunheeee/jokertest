'use strict';

// 우리 배너 브라우저 시험 — 관리자가 화면으로 배너를 올림 → 휴대폰 하단 광고 줄에서 구글 광고(가짜)와 화면마다 번갈아 보임 → 끄면 목록·그림 주소 둘 다 막힘, 구글 꾸러미가 막히면 우리 배너가 대신
// 목록 A18-설정-배포-광고.md 번호 A18-E-021~022 — 켜진 배너는 다른 휴대폰 시험 광고 줄에도 끼므로 @serial(다른 시험 다 끝난 뒤 하나씩), 만든 배너는 끝에 꼭 지움 / 모임만: npx playwright test --list --no-deps tests/mobile/a18-ad-banners.spec.js
const { test, expect, ui } = require('../../helpers/fixtures');
const { E2E } = require('../../helpers/env');
const K = require('../maintenance/_a18-kit');
const k = require('../admin/_a14-kit');

// 1×1 png (진짜로 그려지는 그림 — 깨진 그림이면 화면이 그 배너를 뺌)
const PNG_1X1 = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const TITLE_PREFIX = 'A18 시험 배너';
const LINK = 'https://example.com/a18-banner';

const house = (page) => K.adBanner(page).locator('[data-ad-house]');
const bannerRow = (page, title) => k.listRows(page, '배너 목록').filter({ hasText: title });

/** 지난 시험이 남긴 시험 배너 지우기 (켜진 배너 수가 늘면 차례가 달라짐) */
async function removeLeftovers(adminPage) {
    const { items } = await k.adminApi(adminPage, 'GET', '/ad-banners');
    for (const item of items.filter((row) => row.title.startsWith(TITLE_PREFIX))) {
        await k.adminApi(adminPage, 'DELETE', `/ad-banners/${item.id}`);
    }
}

/** 휴대폰에서 바닥 줄 그림이 진짜로 그려졌는지 (서버가 그림을 줬는지) */
const imageDrawn = (page) => house(page).locator('img').evaluate((img) => img.complete && img.naturalWidth > 0);

/** 플레이어 쿠키로 게임 서버 GET → { status, body|null, type } */
async function playerGet(phone, pathname) {
    const res = await phone.context.request.get(`${E2E.apiUrl}${pathname}`, { headers: { origin: E2E.mobileUrl } });
    let body = null;
    try { body = await res.json(); } catch { /* 그림 몸 */ }
    return { status: res.status(), body, type: res.headers()['content-type'] ?? '' };
}

test('A18-E-021 관리자 화면으로 배너 올림 → 휴대폰 로비 구글(가짜) → 마이페이지 우리 배너(새 창 링크·그림 그려짐) → 뒤로 구글 → 끄면 목록·그림 주소 막힘 → 지움 @serial', async ({ browser, players }) => {
    const title = `${TITLE_PREFIX} ${k.rand()}`;
    const w = await k.openAdmin(browser);
    try {
        await removeLeftovers(w.page);
        // 관리자: 화면으로 올리기
        await k.goMenu(w.page, '배너 광고');
        await w.page.getByRole('button', { name: '새 배너' }).click();
        const form = w.page.getByRole('form', { name: '새 배너' });
        await form.getByLabel('이름').fill(title);
        await form.getByLabel('그림 파일').setInputFiles({ name: 'a18.png', mimeType: 'image/png', buffer: PNG_1X1 });
        await expect(form.getByRole('img', { name: '고른 배너 미리보기' })).toBeVisible();
        await form.getByLabel('누르면 갈 주소').fill(LINK);
        await form.getByRole('button', { name: '올리기' }).click();
        await expect(bannerRow(w.page, title)).toContainText('켜짐 · 지금 보임');
        const preview = bannerRow(w.page, title).getByRole('img', { name: `${title} 배너` });
        await expect.poll(() => preview.evaluate((img) => img.naturalWidth > 0), { message: '관리자 미리보기 그림' }).toBe(true);

        // 휴대폰: 첫 화면은 구글, 화면 옮기면 우리 배너, 뒤로 가면 다시 구글
        const phone = await K.openPhone(players);
        const page = phone.page;
        await expect(K.adBanner(page)).toBeVisible();
        await K.expectFakeFilled(K.adBanner(page), phone.ads);
        await expect(house(page)).toHaveCount(0);

        await page.getByRole('button', { name: '마이페이지', exact: true }).click();
        await expect(page).toHaveURL(/\/mypage$/);
        await expect(house(page)).toBeVisible();
        await expect(K.adSlot(K.adBanner(page))).toHaveCount(0);
        await expect(house(page)).toHaveAttribute('href', LINK);
        await expect(house(page)).toHaveAttribute('target', '_blank');
        await expect(house(page)).toHaveAttribute('rel', 'noopener noreferrer');
        await expect.poll(() => imageDrawn(page), { message: '휴대폰 배너 그림이 그려짐' }).toBe(true);
        // 줄 높이 그대로 (구글 칸과 같은 320×50 안)
        const box = await house(page).locator('img').boundingBox();
        expect(box.height).toBeLessThanOrEqual(50.5);

        await page.goBack();
        await expect(page).toHaveURL(/\/lobby$/);
        await expect(K.adBanner(page).locator('ins.adsbygoogle')).toHaveAttribute('data-ad-status', 'filled');
        await expect(house(page)).toHaveCount(0);

        // 관리자: 끄기 → 플레이어 목록에서 빠지고 그림 주소도 404
        const listed = await playerGet(phone, '/ads/banners');
        const mine = listed.body.banners.find((row) => row.title === title);
        expect(mine, '켜진 배너가 플레이어 목록에 있음').toBeTruthy();
        expect(Object.keys(mine).sort()).toEqual(['id', 'imageUrl', 'linkUrl', 'title']);
        const image = await playerGet(phone, mine.imageUrl);
        expect(image.status).toBe(200);
        expect(image.type).toBe('image/png');

        await bannerRow(w.page, title).getByRole('button', { name: `${title} 끄기` }).click();
        await expect(bannerRow(w.page, title)).toContainText('꺼짐');
        const after = await playerGet(phone, '/ads/banners');
        expect(after.body.banners.some((row) => row.title === title), '끈 배너가 목록에 남음').toBe(false);
        expect((await playerGet(phone, mine.imageUrl)).status, '끈 배너 그림 주소').toBe(404);

        // 관리자: 화면으로 지우기 (확인 창)
        await bannerRow(w.page, title).getByRole('button', { name: `${title} 지우기` }).click();
        const confirm = w.page.getByRole('dialog', { name: '배너를 지울까요?' });
        await confirm.getByRole('button', { name: '지우기', exact: true }).click();
        await expect(bannerRow(w.page, title)).toHaveCount(0);
    } finally {
        await removeLeftovers(w.page).catch(() => {});
        await w.close();
    }
});

test('A18-E-022 구글 광고 꾸러미가 막힌 휴대폰(광고 막기) + 켜진 배너 → 로비 첫 화면부터 우리 배너, 줄 높이 그대로 @serial', async ({ browser, players }) => {
    const title = `${TITLE_PREFIX} ${k.rand()}`;
    const w = await k.openAdmin(browser);
    try {
        await removeLeftovers(w.page);
        await k.adminApi(w.page, 'POST', '/ad-banners', { title, imageBase64: PNG_1X1.toString('base64'), linkUrl: null, startsAt: null, endsAt: null });

        const phone = await players.add({ mobile: true, lobby: false });
        const blocked = [];
        // 광고 주소 전부 막음 (꾸러미 포함 — 광고 막기 프로그램 흉내)
        await phone.context.route((url) => /(^|\.)(googlesyndication\.com|doubleclick\.net)$/i.test(url.hostname), (route) => {
            blocked.push(route.request().url());
            return route.abort();
        });
        await ui.gotoLobby(phone.page);
        const page = phone.page;
        await expect(house(page)).toBeVisible();
        expect(blocked.length, '광고 꾸러미를 부르려다 막힘').toBeGreaterThan(0);
        await expect(K.adSlot(K.adBanner(page))).toHaveCount(0);
        // 링크 없는 배너 → 눌러도 갈 곳 없음 (a 아님)
        expect(await house(page).evaluate((el) => el.tagName)).toBe('DIV');
        await expect.poll(() => imageDrawn(page)).toBe(true);
        const strip = await K.adBanner(page).boundingBox();
        expect(Math.round(strip.height), '광고 줄 높이 3.625rem(58px)').toBe(58);
    } finally {
        await removeLeftovers(w.page).catch(() => {});
        await w.close();
    }
});
