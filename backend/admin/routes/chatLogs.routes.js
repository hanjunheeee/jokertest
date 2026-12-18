'use strict';

// 채팅 기록 경로 파일, /admin-api/chat-logs 아래 GET /(찾기) · DELETE /rooms/:roomId(한 방 지우기) · DELETE /:id(한 줄 지우기)
// admin/index.js가 붙임 (로그인·쓰기 확인은 admin/index.js가 앞에 붙여 둠)
const express = require('express');

const controller = require('../controllers/chatLogs.controller');

const router = express.Router();

router.get('/', controller.listChatLogs);
router.delete('/rooms/:roomId', controller.deleteRoomChatLogs);
router.delete('/:id', controller.deleteChatLog);

module.exports = router;
