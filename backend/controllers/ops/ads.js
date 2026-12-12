// 우리 배너 사용자 처리기 파일, 지금 보일 배너 목록 · 배너 그림 (로그인한 사람만, 경로가 verifyToken을 앞에 둠)
// routes/ad.routes.js가 부름, 켜짐·기간 판단은 services/ops/adBanners.js 한 곳
const adBanners = require("../../services/ops/adBanners");

// 배너 번호 모양 (1 이상 정수, 표 칸 INT 범위 안) — 예: "12" → 맞음, "0"·"1e3"·"99999999999" → 404
const BANNER_ID_PATTERN = /^[1-9]\d{0,8}$/;

// GET /ads/banners → { ok, banners:[{ id, title, linkUrl, imageUrl }] }
exports.listBanners = async (req, res, next) => {
    try {
        res.json({ ok: true, banners: await adBanners.listLiveBanners() });
    } catch (error) { next(error); }
};

// GET /ads/banners/:id/image → 그림 파일 (종류는 올릴 때 파일 머리로 정한 값으로 고정, 꺼짐·기간 밖은 404)
// 그림 주소 끝 v=가 바뀌면 새로 받으니 5분은 브라우저가 들고 있어도 됨 (보일지 말지는 목록이 정함)
exports.bannerImage = async (req, res, next) => {
    try {
        if (!BANNER_ID_PATTERN.test(String(req.params.id))) throw adBanners.bannerNotFound();
        const { bytes, type } = await adBanners.getLiveImage({ id: Number(req.params.id) });
        res.set("Content-Type", type);
        res.set("Cache-Control", "private, max-age=300");
        res.send(bytes);
    } catch (error) { next(error); }
};
