'use strict';

// 우리 배너 경로 파일, /admin-api/ad-banners 아래 (목록 · 올리기 · 켜고 끄기 · 지우기 · 그림 미리보기)
// admin/index.js가 붙임 (로그인·쓰기 확인은 admin/index.js가 앞에 붙여 둠)
const express = require('express');
const controller = require('../controllers/adBanners.controller');

const router = express.Router();

router.get('/', controller.list);
router.post('/', controller.create);
router.patch('/:id', controller.toggle);
router.delete('/:id', controller.remove);
router.get('/:id/image', controller.image);

module.exports = router;
