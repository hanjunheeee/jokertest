// 채팅 기록 표(chat_logs) 모델, 대기방·판 채팅 원문 한 줄 (30일 보관)
// models/index.js가 읽음, chatLogWriter가 모아 넣고 chatLogRetention이 지우고 관리자 채팅 기록이 읽음 (마이그레이션 0036)
module.exports = (sequelize, DataTypes) => {
  const ChatLog = sequelize.define('ChatLog', {
    id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
    // 'ROOM' | 'GAME'
    scope: { type: DataTypes.STRING(8), allowNull: false },
    room_id: { type: DataTypes.STRING(64), allowNull: true },
    room_code: { type: DataTypes.STRING(16), allowNull: true },
    game_id: { type: DataTypes.STRING(64), allowNull: true },
    channel: { type: DataTypes.STRING(16), allowNull: false },
    day_index: { type: DataTypes.SMALLINT, allowNull: true },
    phase: { type: DataTypes.STRING(24), allowNull: true },
    message_id: { type: DataTypes.STRING(64), allowNull: false },
    sender_uuid: { type: DataTypes.STRING(36), allowNull: false },
    nickname: { type: DataTypes.STRING(50), allowNull: true },
    text: { type: DataTypes.STRING(500), allowNull: false },
    sent_at: { type: DataTypes.DATE(3), allowNull: false },
    server_id: { type: DataTypes.STRING(64), allowNull: true },
  }, {
    tableName: 'chat_logs',
    timestamps: false,
    indexes: [
      { fields: ['message_id'], name: 'chat_logs_message_unique', unique: true },
      { fields: ['sent_at'], name: 'chat_logs_sent_idx' },
      { fields: ['game_id', 'sent_at'], name: 'chat_logs_game_sent_idx' },
      { fields: ['room_id', 'sent_at'], name: 'chat_logs_room_sent_idx' },
      { fields: ['sender_uuid', 'sent_at'], name: 'chat_logs_sender_sent_idx' },
    ],
  });

  return ChatLog;
};
