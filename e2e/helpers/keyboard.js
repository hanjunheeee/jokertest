'use strict';

// 화면 키보드 흉내 파일: 안드로이드식(창 높이 자체를 줄임)·iOS식(visualViewport 높이·위 밀림만 가짜로 줄임) + 키보드 위 보이는 칸 재기
// tests/mobile 키보드 시험이 씀 — 진짜 폰 키보드가 아니라서 실기기에서 다를 수 있음 (iOS 스크롤 끌어올림 등)
const { expect } = require('@playwright/test');

// 폰 키보드 높이 (글자 추천 줄 포함한 보통 값)
const KEYBOARD_PX = 320;

/**
 * iOS식 흉내 준비: visualViewport.height·offsetTop을 window.__fakeKeyboard 값만큼 줄여 보이게 함
 * page.goto보다 먼저 한 번 (창 새로 열 때마다 다시 걸림)
 */
async function installFakeKeyboard(page) {
    await page.addInitScript(() => {
        const viewport = window.visualViewport;
        if (!viewport) return;
        const proto = Object.getPrototypeOf(viewport);
        const realHeight = Object.getOwnPropertyDescriptor(proto, 'height').get;
        const realOffsetTop = Object.getOwnPropertyDescriptor(proto, 'offsetTop').get;
        // keyboard = 키보드가 덮은 높이, pan = iOS가 보이는 칸을 아래로 민 만큼 (덮인 바닥이 그만큼 줄어듦)
        window.__fakeKeyboard = { keyboard: 0, pan: 0 };
        Object.defineProperty(proto, 'height', {
            configurable: true,
            get() { return realHeight.call(this) - window.__fakeKeyboard.keyboard; },
        });
        Object.defineProperty(proto, 'offsetTop', {
            configurable: true,
            get() { return realOffsetTop.call(this) + window.__fakeKeyboard.pan; },
        });
    });
}

// 가짜 값 바꾸고 resize·scroll 알림 (진짜 iOS도 둘 다 옴)
// pan 'auto' = 사파리처럼 초점 칸이 키보드 위로 보일 만큼만 밂 (초점 칸 아래 끝 + 8px 기준, 키보드 높이까지)
async function setFakeKeyboard(page, keyboard, pan) {
    await page.evaluate(([k, p]) => {
        if (p === 'auto') {
            const el = document.activeElement;
            const bottom = el && el !== document.body ? el.getBoundingClientRect().bottom + 8 : 0;
            p = Math.round(Math.max(0, Math.min(k, bottom - (document.documentElement.clientHeight - k))));
        }
        window.__fakeKeyboard.keyboard = k;
        window.__fakeKeyboard.pan = p;
        window.visualViewport.dispatchEvent(new Event('resize'));
        window.visualViewport.dispatchEvent(new Event('scroll'));
    }, [keyboard, pan]);
}

/** iOS식 키보드 올림 (pan: 사파리가 보이는 칸을 아래로 민 px, 'auto'면 초점 칸만큼) */
const iosUp = (page, { height = KEYBOARD_PX, pan = 0 } = {}) => setFakeKeyboard(page, height, pan);
/** iOS식 키보드 내림 */
const iosDown = (page) => setFakeKeyboard(page, 0, 0);

// 안드로이드식: 창 원래 크기 기억 (page마다)
const fullSize = new WeakMap();

/** 안드로이드식 키보드 올림: 창 높이를 키보드만큼 줄임 (크롬 interactive-widget=resizes-content와 같은 결과) */
async function androidUp(page, { height = KEYBOARD_PX } = {}) {
    const size = fullSize.get(page) ?? page.viewportSize();
    fullSize.set(page, size);
    await page.setViewportSize({ width: size.width, height: size.height - height });
}

/** 안드로이드식 키보드 내림: 원래 크기로 */
async function androidDown(page) {
    const size = fullSize.get(page);
    if (!size) return;
    fullSize.delete(page);
    await page.setViewportSize(size);
}

/** 창 크기 바꾸기 (돌리기·낮은 화면) — 안드로이드식 원래 크기도 새 값으로 */
async function resize(page, size) {
    fullSize.delete(page);
    await page.setViewportSize(size);
    // 창 크기 알림(resize)이 화면에 다 닿을 때까지 두 그림 틀 기다림
    await page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))));
}

/**
 * 키보드 위 보이는 칸과 요소 자리 재기 → { visibleTop, visibleBottom, boxes: [{ top, bottom, hit }] }
 * hit = 요소 가운데를 눌렀을 때 그 요소(또는 안쪽)가 받는지 (덮개·다른 창에 가렸으면 false)
 */
async function measure(locators) {
    const page = locators[0].page();
    const handles = await Promise.all(locators.map((l) => l.elementHandle()));
    return page.evaluate((els) => {
        const viewport = window.visualViewport;
        const visibleTop = viewport.offsetTop;
        const visibleBottom = viewport.offsetTop + viewport.height;
        const boxes = els.map((el) => {
            const r = el.getBoundingClientRect();
            const x = r.left + r.width / 2;
            const y = r.top + r.height / 2;
            const atPoint = document.elementFromPoint(x, y);
            return { top: r.top, bottom: r.bottom, hit: Boolean(atPoint && (atPoint === el || el.contains(atPoint))) };
        });
        return { visibleTop, visibleBottom, boxes };
    }, handles);
}

/** 요소 전부가 키보드 위 보이는 칸 안에 있고 누를 수 있음 (1px 어긋남은 봐줌) */
async function expectInsideVisible(...locators) {
    const { visibleTop, visibleBottom, boxes } = await measure(locators);
    boxes.forEach((box, i) => {
        const name = String(locators[i]);
        expect(box.top, `${name} 위 끝이 보이는 칸 위(${visibleTop})로 나감`).toBeGreaterThanOrEqual(visibleTop - 1);
        expect(box.bottom, `${name} 아래 끝이 키보드(${visibleBottom}) 밑으로 감`).toBeLessThanOrEqual(visibleBottom + 1);
        expect(box.hit, `${name} 가운데가 다른 것에 덮임`).toBe(true);
    });
}

/** <html> 키보드 표시 읽기 → 'shrink'(안드로이드식) | 'cover'(iOS식) | null(없음) */
async function keyboardMark(page) {
    return page.evaluate(() => document.documentElement.getAttribute('data-keyboard'));
}

module.exports = {
    KEYBOARD_PX,
    installFakeKeyboard,
    iosUp,
    iosDown,
    androidUp,
    androidDown,
    resize,
    measure,
    expectInsideVisible,
    keyboardMark,
};
