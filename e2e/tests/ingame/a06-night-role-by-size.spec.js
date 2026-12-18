'use strict';

// 인원별 밤 시민 채팅 브라우저 시험 (PC) — 자동 구성 5~10명 판마다 판에 있는 직업 봇이 다 밤 채팅을 해도 시민 사람 칸은 0줄이고 까닭 글이 보임
// 목록 A06-판중-채팅.md 번호 A06-E-037~042
const { test, expect } = require('../../helpers/fixtures');
const a = require('./a-day/_lib');
const c = require('./c-chat/_lib');
const k = require('./_a06-simple-kit');
// 2026-12-05 추천 구성: 자동 구성 = 정원별 추천 구성 (5명 광1 의1 … 8명부터 광대 2), 옛 표(6명부터 의사·광대 늘 1) 대신 씀
const { recommendedSpecials } = require('../../helpers/roles');

[5, 6, 7, 8, 9, 10].forEach((size, i) => {
    const id = `A06-E-${String(37 + i).padStart(3, '0')}`;
    const smoke = size === 5 ? ' @smoke' : '';
    // 직업 칸 하나에 봇 하나 (같은 직업 둘이면 봇도 둘)
    const specials = recommendedSpecials(size);
    const kinds = new Set(specials).size;

    test(`${id} 자동 구성 ${size}명 판: 직업 봇(${kinds}개 직업)이 다 밤 채팅 → 시민 칸 0줄 + 까닭 글 보임 @game${smoke}`, async ({ user, table }) => {
        if (size >= 8) test.setTimeout(240_000);
        // 판 차리기 전에 걸어야 화면 소켓이 받은 알림이 다 적힘
        const frames = c.watchSocket(user.page);
        // 사람 시민, 봇 앞에서부터 그 인원에 있는 직업 하나씩 (자동 구성에 그 직업이 없으면 여기서 걸림)
        const t = await k.deal(table, user, { bots: size - 1, me: 'CITIZEN', botRoles: specials });
        const page = user.page;
        // 자동 구성이 목록대로인지: 시민 아닌 직업이 딱 이만큼
        const s = await t.state();
        expect(s.players.filter((p) => p.role !== 'CITIZEN').map((p) => p.role).sort(), '시민 아닌 직업').toEqual([...specials].sort());

        await a.toDay(t);
        await c.phaseTo(t, 'NIGHT');
        await k.readableOnceClear(page, k.closedNote(page));
        await expect(k.closedNote(page)).toHaveText(k.CLOSED_TEXT);
        await expect(c.chatBox(page)).toHaveCount(0);

        // 판에 있는 직업 봇이 하나씩 밤 채팅 (자기도 받음 = 글이 진짜 나감, 같은 직업 동료도 받음)
        const texts = [];
        for (let b = 0; b < specials.length; b += 1) {
            const text = c.uniq(`${specials[b]}밤말`);
            texts.push(text);
            expect((await c.botNightSay(t, b, text))?.ok, `${specials[b]} 봇 밤 채팅`).toBe(true);
            await expect.poll(() => k.heard(t.bots[b], k.ROLE_EVT, text), { message: `${specials[b]} 봇이 자기 글을 받음` }).toBe(true);
        }

        // 시민 칸 0줄
        await expect(c.chatLog(page).getByRole('listitem')).toHaveCount(0);
        // 그 뒤에 보낸 단계 알림이 화면에 올 때까지 → 그 앞에 보낸 채팅이 있었다면 이미 와 있음
        await k.fencePage(t, frames);
        expect(frames.filter((f) => f.event === k.ROLE_EVT).length, '시민 화면 소켓이 받은 직업 채팅 수').toBe(0);
        for (const text of texts) await expect(c.chatLog(page)).not.toContainText(text);
    });
});
