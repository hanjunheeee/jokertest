'use strict';

// 우리 배너 관리 서비스 파일, 배너 목록 · 올리기 · 켜고 끄기 · 지우기 · 그림 미리보기 + 관리자 기록
// adBanners.controller.js가 부름, 사용자에게 보일지(켜짐·기간) 판단은 services/ops/adBanners.js isLive 한 곳
const { createError } = require('../../../utils/appError');
const audit = require('../core/audit');
const { AUDIT_ACTIONS } = require('../core/auditActions');
const queryQueue = require('../core/queryQueue');
const { isLive } = require('../../../services/ops/adBanners');

const defaultDb = () => require('../../../repositories/common/db');

// 그림 한 장 상한 64KB (base64로 바꾸면 약 87KB → 요청 본문 상한 100kb 안, middlewares/bodyGuard.middleware.js)
const MAX_IMAGE_BYTES = 64 * 1024;
const MAX_TITLE_LENGTH = 40;
const MAX_LINK_LENGTH = 500;
// 배너 수 상한 (실수·도배로 표가 끝없이 커지지 않게, 한 장 64KB × 30 = 2MB 안)
const MAX_BANNERS = 30;

// 받는 그림 종류: 파일 머리 바이트 → 종류 (확장자·화면이 보낸 종류는 안 믿음, svg·html은 머리가 안 맞아 거절)
const IMAGE_SIGNATURES = Object.freeze([
    { type: 'image/png', parts: [[0, '89504e470d0a1a0a']] },
    { type: 'image/jpeg', parts: [[0, 'ffd8ff']] },
    { type: 'image/gif', parts: [[0, '474946383761']] }, // GIF87a
    { type: 'image/gif', parts: [[0, '474946383961']] }, // GIF89a
    { type: 'image/webp', parts: [[0, '52494646'], [8, '57454250']] }, // RIFF····WEBP
]);
const BASE64_PATTERN = /^[A-Za-z0-9+/]+={0,2}$/;
// 제어 글자 (줄 바꿈·탭·널 등)
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;

const isoOf = (value) => (value ? new Date(value).toISOString() : null);

const invalidBanner = (field) => {
    const error = createError('배너 값이 규칙에 맞지 않아요. 표시된 칸을 고쳐 주세요.', 400, 'INVALID_AD_BANNER');
    error.details = { field };
    return error;
};
const bannerNotFound = () => createError('배너를 찾을 수 없어요.', 404, 'AD_BANNER_NOT_FOUND');

const hasBytes = (bytes, offset, hex) => {
    const want = Buffer.from(hex, 'hex');
    return bytes.length >= offset + want.length && bytes.subarray(offset, offset + want.length).equals(want);
};

// 파일 머리 → 종류, 모르는 파일은 null (예: PNG 머리 → 'image/png', '<svg' → null)
const sniffImageType = (bytes) => IMAGE_SIGNATURES.find(({ parts }) => parts.every(([offset, hex]) => hasBytes(bytes, offset, hex)))?.type ?? null;

// base64 글자 → { bytes, type } (깨진 base64·빈 파일·64KB 넘음·그림 아님은 image 칸 400)
const readImage = (value) => {
    if (typeof value !== 'string' || value.length % 4 !== 0 || !BASE64_PATTERN.test(value)) throw invalidBanner('image');
    // 풀기 전에 길이로 먼저 거름 (큰 글자를 통째로 풀지 않게)
    if (value.length > Math.ceil(MAX_IMAGE_BYTES / 3) * 4) throw invalidBanner('image');
    const bytes = Buffer.from(value, 'base64');
    if (bytes.length === 0 || bytes.length > MAX_IMAGE_BYTES) throw invalidBanner('image');
    const type = sniffImageType(bytes);
    if (!type) throw invalidBanner('image');
    return { bytes, type };
};

// 이름: 앞뒤 공백 빼고 1~40자, 제어 글자 없음
const readTitle = (value) => {
    const title = typeof value === 'string' ? value.trim() : '';
    if (!title || title.length > MAX_TITLE_LENGTH || CONTROL_CHARS.test(title)) throw invalidBanner('title');
    return title;
};

// 눌렀을 때 가는 주소: 비우면 null, https://로 시작하는 주소만
// javascript:·data:·http:·//주소·앞뒤 공백·제어 글자·아이디 붙은 주소(https://좋은곳@나쁜곳)는 거절
// 예: 'https://example.com/event' → 그대로, ' https://a.com'·'JaVaScRiPt:alert(1)' → 400
const readLinkUrl = (value) => {
    if (value === null || value === undefined || value === '') return null;
    if (typeof value !== 'string' || value.length > MAX_LINK_LENGTH || !value.startsWith('https://') || /\s/.test(value) || CONTROL_CHARS.test(value)) {
        throw invalidBanner('linkUrl');
    }
    let url;
    try {
        url = new URL(value);
    } catch {
        throw invalidBanner('linkUrl');
    }
    if (url.protocol !== 'https:' || !url.hostname || url.username || url.password) throw invalidBanner('linkUrl');
    return value;
};

// 날짜 칸: null 또는 ISO 글자 → Date (틀리면 그 칸 이름으로 400)
const readOptionalDate = (value, field) => {
    if (value === null || value === undefined) return null;
    const date = new Date(String(value));
    if (typeof value !== 'string' || Number.isNaN(date.getTime())) throw invalidBanner(field);
    return date;
};

// 올릴 값 검사 → 표 한 줄 (끝 시각은 시작 시각 뒤)
const toNewRow = (input) => {
    const title = readTitle(input.title);
    const image = readImage(input.imageBase64);
    const linkUrl = readLinkUrl(input.linkUrl);
    const startsAt = readOptionalDate(input.startsAt, 'startsAt');
    const endsAt = readOptionalDate(input.endsAt, 'endsAt');
    if (startsAt && endsAt && endsAt <= startsAt) throw invalidBanner('endsAt');
    return { title, image_data: image.bytes, image_type: image.type, link_url: linkUrl, starts_at: startsAt, ends_at: endsAt };
};

// 표 한 줄 → 화면 모양 (그림 바이트는 안 실음, 크기만)
// 예: { title:'겨울 행사', image_type:'image/png', image_bytes:2048, is_active:1 } → { title:'겨울 행사', imageType:'image/png', imageBytes:2048, isActive:true, isLive:true, … }
const toView = (row, now = Date.now()) => ({
    id: Number(row.id),
    title: row.title,
    imageType: row.image_type,
    imageBytes: Number(row.image_bytes),
    linkUrl: row.link_url ?? null,
    startsAt: isoOf(row.starts_at),
    endsAt: isoOf(row.ends_at),
    isActive: Boolean(row.is_active),
    isLive: isLive(row, now),
    createdAt: isoOf(row.created_at),
});

const VIEW_COLUMNS = 'id, title, image_type, LENGTH(image_data) AS image_bytes, link_url, starts_at, ends_at, is_active, created_at';

const select = (db, sql, replacements) => db.sequelize.query(queryQueue.withTimeoutHint(sql), {
    replacements, type: db.Sequelize.QueryTypes.SELECT,
});

const findView = async (db, id, transaction) => {
    const [row] = await db.sequelize.query(`SELECT ${VIEW_COLUMNS} FROM ad_banners WHERE id = :id`, {
        replacements: { id }, type: db.Sequelize.QueryTypes.SELECT, transaction,
    });
    return row ? toView(row) : null;
};

// 목록: 새로 올린 것부터 전부 (상한 30개라 쪽 나눔 없음)
const listBanners = async ({ db = defaultDb() } = {}) => queryQueue.run(async () => {
    const rows = await select(db, `SELECT ${VIEW_COLUMNS} FROM ad_banners ORDER BY id DESC`, {});
    return { items: rows.map((row) => toView(row)) };
});

// 올리기 → { banner } (30개 넘으면 409, 관리자 둘이 같은 순간 올려 하나 넘는 것은 그냥 둠)
const createBanner = async ({ req, input }, { db = defaultDb() } = {}) => {
    const fields = toNewRow(input);
    return db.sequelize.transaction(async (transaction) => {
        if (await db.AdBanner.count({ transaction }) >= MAX_BANNERS) {
            throw createError(`배너는 ${MAX_BANNERS}개까지예요. 안 쓰는 배너를 지운 뒤 올려 주세요.`, 409, 'AD_BANNER_LIMIT');
        }
        const now = new Date();
        const row = await db.AdBanner.create({
            ...fields, is_active: true, created_by_admin_id: req.admin.id, created_at: now, updated_at: now,
        }, { transaction });
        const banner = await findView(db, row.id, transaction);
        await audit.record({
            req, action: AUDIT_ACTIONS.AD_BANNER_CREATE, targetType: 'ad_banner', targetId: banner.id, after: banner,
        }, { transaction, db });
        return { banner };
    });
};

// 켜고 끄기 → { banner }
const toggleBanner = async ({ req, id, isActive }, { db = defaultDb() } = {}) => db.sequelize.transaction(async (transaction) => {
    const row = await db.AdBanner.findOne({ where: { id }, attributes: ['id', 'is_active'], transaction, lock: transaction.LOCK.UPDATE });
    if (!row) throw bannerNotFound();
    const before = Boolean(row.get('is_active'));
    await row.update({ is_active: isActive, updated_at: new Date() }, { transaction });
    const banner = await findView(db, id, transaction);
    await audit.record({
        req, action: AUDIT_ACTIONS.AD_BANNER_TOGGLE, targetType: 'ad_banner', targetId: id,
        before: { isActive: before }, after: { isActive: banner.isActive },
    }, { transaction, db });
    return { banner };
});

// 지우기 → { id } (기록엔 그림 빼고 남김)
const deleteBanner = async ({ req, id }, { db = defaultDb() } = {}) => db.sequelize.transaction(async (transaction) => {
    const banner = await findView(db, id, transaction);
    if (!banner) throw bannerNotFound();
    await db.AdBanner.destroy({ where: { id }, transaction });
    await audit.record({
        req, action: AUDIT_ACTIONS.AD_BANNER_DELETE, targetType: 'ad_banner', targetId: id, before: banner, after: { deleted: true },
    }, { transaction, db });
    return { id };
});

// 미리보기 그림 → { bytes, type } (꺼진 것·기간 밖도 관리자는 봄)
const getImage = async ({ id }, { db = defaultDb() } = {}) => {
    const row = await db.AdBanner.findOne({ where: { id }, attributes: ['image_data', 'image_type'], raw: true });
    if (!row) throw bannerNotFound();
    return { bytes: row.image_data, type: row.image_type };
};

module.exports = {
    MAX_IMAGE_BYTES, MAX_BANNERS, sniffImageType, readImage, readLinkUrl, toNewRow,
    listBanners, createBanner, toggleBanner, deleteBanner, getImage,
};
