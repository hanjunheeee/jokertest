'use strict';

// 우리 배너 경로 처리 파일, 요청 모양 검사 한 번(모르는 칸 거절) → 배너 서비스 → 응답 (값 규칙은 서비스가 INVALID_AD_BANNER로)
// adBanners.routes.js가 붙임 (목록 · 올리기 · 켜고 끄기 · 지우기 · 그림 미리보기)
const { createError } = require('../../utils/appError');
const banners = require('../services/adBanners/manage');

const CREATE_FIELDS = Object.freeze(['title', 'imageBase64', 'linkUrl', 'startsAt', 'endsAt']);

const invalid = (field) => {
    const error = createError('입력한 값을 다시 확인해 주세요.', 400, 'INVALID_INPUT');
    error.details = { field };
    return error;
};

const readBody = (body, allowed) => {
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw invalid('body');
    const unknown = Object.keys(body).find((key) => !allowed.includes(key));
    if (unknown) throw invalid(unknown);
    return body;
};

// 배너 번호 (1 이상 정수, 표 칸 INT 범위 안) — 예: '12' → 12, '0'·'x' → 400
const readId = (params) => {
    const text = String(params?.id);
    if (!/^[1-9]\d{0,8}$/.test(text)) throw invalid('id');
    return Number(text);
};

// GET /admin-api/ad-banners → { ok, items }
exports.list = async (req, res) => {
    res.json({ ok: true, ...(await banners.listBanners()) });
};

// POST /admin-api/ad-banners { title, imageBase64, linkUrl|null, startsAt|null, endsAt|null } → 201 { ok, banner }
exports.create = async (req, res) => {
    const input = readBody(req.body, CREATE_FIELDS);
    res.status(201).json({ ok: true, ...(await banners.createBanner({ req, input })) });
};

// PATCH /admin-api/ad-banners/:id { isActive } → { ok, banner }
exports.toggle = async (req, res) => {
    const id = readId(req.params);
    const { isActive } = readBody(req.body, ['isActive']);
    if (typeof isActive !== 'boolean') throw invalid('isActive');
    res.json({ ok: true, ...(await banners.toggleBanner({ req, id, isActive })) });
};

// DELETE /admin-api/ad-banners/:id → { ok, id }
exports.remove = async (req, res) => {
    const id = readId(req.params);
    res.json({ ok: true, ...(await banners.deleteBanner({ req, id })) });
};

// GET /admin-api/ad-banners/:id/image → 그림 파일 (종류는 올릴 때 정한 값으로 고정)
exports.image = async (req, res) => {
    const id = readId(req.params);
    const { bytes, type } = await banners.getImage({ id });
    res.set('Content-Type', type);
    res.send(bytes);
};
