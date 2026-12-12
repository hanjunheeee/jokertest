// 우리 배너 경로 파일, /ads 아래 지금 보일 배너 목록 · 배너 그림 (둘 다 로그인)
// index.js가 /ads에 붙임, 처리기는 controllers/ops/ads.js (모바일 하단 광고 줄이 부름)
const express = require("express");
const router  = express.Router();

const { verifyToken } = require("../middlewares/auth.middleware");
const adsController = require("../controllers/ops/ads");

router.get("/banners", verifyToken, adsController.listBanners);
router.get("/banners/:id/image", verifyToken, adsController.bannerImage);

module.exports = router;
