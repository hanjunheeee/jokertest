'use strict';

// 우리 배너 사용자 읽기 파일, 지금 보일 배너 목록 · 배너 그림 내어 주기 (켜짐 + 기간 안인 것만)
// routes/ad.routes.js(로그인한 사람)가 부름, 관리자 배너 서비스는 "지금 보임" 판단(isLive)만 가져다 씀
const { createError } = require('../../utils/appError');

const defaultDb = () => require('../../repositories/common/db');

const timeOf = (value) => (value ? new Date(value).getTime() : null);

// 지금 사용자에게 보이나: 켜짐 + 시작 지남(없으면 바로) + 끝 전(없으면 끝 없음)
// 예: { is_active:1, starts_at:null, ends_at:'2026-12-01' }, 12월 2일 → false
const isLive = (row, now = Date.now()) => {
    if (!row.is_active) return false;
    const startsAt = timeOf(row.starts_at);
    const endsAt = timeOf(row.ends_at);
    return (startsAt === null || startsAt <= now) && (endsAt === null || endsAt > now);
};

const bannerNotFound = () => createError('배너를 찾을 수 없어요.', 404, 'AD_BANNER_NOT_FOUND');

// 지금 보일 배너 → [{ id, title, linkUrl, imageUrl }] (등록 순서, 만든 관리자 같은 관리자 값은 안 실음)
// 그림 주소 끝 v=바꾼 시각 → 그림을 바꾸면 브라우저가 새로 받음
const listLiveBanners = async ({ db = defaultDb(), now = Date.now() } = {}) => {
    const rows = await db.AdBanner.findAll({
        where: { is_active: true },
        attributes: ['id', 'title', 'link_url', 'starts_at', 'ends_at', 'is_active', 'updated_at'],
        order: [['id', 'ASC']],
        raw: true,
    });
    return rows.filter((row) => isLive(row, now)).map((row) => ({
        id: Number(row.id),
        title: row.title,
        linkUrl: row.link_url ?? null,
        imageUrl: `/ads/banners/${row.id}/image?v=${timeOf(row.updated_at)}`,
    }));
};

// 배너 그림 하나 → { bytes, type } (꺼짐·기간 밖·없는 번호는 같은 404, 있는지도 안 드러남)
const getLiveImage = async ({ id }, { db = defaultDb(), now = Date.now() } = {}) => {
    const row = await db.AdBanner.findOne({ where: { id }, raw: true });
    if (!row || !isLive(row, now)) throw bannerNotFound();
    return { bytes: row.image_data, type: row.image_type };
};

module.exports = { isLive, listLiveBanners, getLiveImage, bannerNotFound };
