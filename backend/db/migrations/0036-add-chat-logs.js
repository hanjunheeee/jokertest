'use strict';

// 채팅 기록 표 마이그레이션, 대기방·판 채팅 원문을 30일 남기는 표(chat_logs) 새로
// scripts/migrate-db.js 목록이 씀, services/ops/chatLogWriter가 모아 넣고 chatLogRetention이 30일 지난 줄 지움, 관리자 채팅 기록 화면이 읽음
// 없는 표·목차만 만듦 (다시 돌려도 안전), down은 이 표만 지움

const TABLES = Object.freeze({
    CHAT_LOGS: 'chat_logs',
});

// 표 정의
// 외래 키 안 검: 판 결과 줄보다 채팅 줄이 먼저 들어가고, 탈퇴해도 30일까지 그대로 둠 (ad_banners·coupons와 같음)
const tableDefinitions = (Sequelize) => [
    [TABLES.CHAT_LOGS, {
        id: { type: Sequelize.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true, allowNull: false },
        // 'ROOM'(대기방) | 'GAME'(판)
        scope: { type: Sequelize.STRING(8), allowNull: false },
        // 대기방 id, 판이면 그 판을 연 방 id
        room_id: { type: Sequelize.STRING(64), allowNull: true },
        // 사람이 보는 방 코드 6자리 (관리자 찾기용)
        room_code: { type: Sequelize.STRING(16), allowNull: true },
        // 판 id (= game_results.id), 대기방이면 빈 값
        game_id: { type: Sequelize.STRING(64), allowNull: true },
        // ROOM | DAY | DEAD | 직업 채널(JOKER·DOCTOR·GUARD·WITCH_HUNTER…)
        channel: { type: Sequelize.STRING(16), allowNull: false },
        // 판 몇 일째 · 단계(DAY·TRIBUNAL·NIGHT…), 대기방이면 빈 값
        day_index: { type: Sequelize.SMALLINT, allowNull: true },
        phase: { type: Sequelize.STRING(24), allowNull: true },
        // 소켓 메시지 id (같은 줄 두 번 넣기 막음)
        message_id: { type: Sequelize.STRING(64), allowNull: false },
        sender_uuid: { type: Sequelize.STRING(36), allowNull: false },
        // 보낼 때 닉네임 복사본 (나중에 바꾸거나 탈퇴해도 그때 이름)
        nickname: { type: Sequelize.STRING(50), allowNull: true },
        // 검사 끝난 원문 (금지어 가리기 전), 지금 최대 150자
        text: { type: Sequelize.STRING(500), allowNull: false },
        // 보낸 시각 UTC, 1/1000초까지
        sent_at: { type: Sequelize.DATE(3), allowNull: false },
        // 넣은 Node 이름 (여러 대 문제 추적용)
        server_id: { type: Sequelize.STRING(64), allowNull: true },
    }],
];

// 목차: 메시지 id 유일 + 30일 지우기·기간 찾기 + 판·방·사람으로 찾기
const INDEXES = Object.freeze({
    [TABLES.CHAT_LOGS]: [
        { name: 'chat_logs_message_unique', fields: ['message_id'], unique: true },
        { name: 'chat_logs_sent_idx', fields: ['sent_at'], unique: false },
        { name: 'chat_logs_game_sent_idx', fields: ['game_id', 'sent_at'], unique: false },
        { name: 'chat_logs_room_sent_idx', fields: ['room_id', 'sent_at'], unique: false },
        { name: 'chat_logs_sender_sent_idx', fields: ['sender_uuid', 'sent_at'], unique: false },
    ],
});

// showIndex 결과 칸 이름만 (MySQL은 객체, 가짜는 글자)
const indexFieldNames = (index) => (Array.isArray(index?.fields) ? index.fields : []).map((field) => (
    typeof field === 'string' ? field : (field?.attribute ?? field?.name ?? '')
));

// 표 하나 칸 대조 (NULL 허용·기본 키까지)
const verifyColumns = async (queryInterface, table, columns) => {
    const described = await queryInterface.describeTable(table);
    for (const [column, definition] of Object.entries(columns)) {
        const actual = described[column];
        if (!actual) throw new Error(`0036: ${table}.${column} 칸이 없음`);
        if (actual.allowNull !== undefined && actual.allowNull !== (definition.allowNull !== false)) {
            throw new Error(`0036: ${table}.${column} NULL 허용이 다름`);
        }
        if (definition.primaryKey && actual.primaryKey !== undefined && actual.primaryKey !== true) {
            throw new Error(`0036: ${table}.${column}이 기본 키가 아님`);
        }
    }
};

module.exports = {
    name: '0036-add-chat-logs',

    async up(queryInterface, Sequelize) {
        const existing = new Set(await queryInterface.showAllTables());
        for (const [table, columns] of tableDefinitions(Sequelize)) {
            if (!existing.has(table)) await queryInterface.createTable(table, columns);
        }
        // 목차는 표와 따로 확인 (표만 만들고 죽은 경우)
        for (const [table, indexes] of Object.entries(INDEXES)) {
            const present = await queryInterface.showIndex(table);
            for (const index of indexes) {
                if (present.some((candidate) => candidate.name === index.name)) continue;
                await queryInterface.addIndex(table, index.fields, { name: index.name, unique: index.unique });
            }
        }
    },

    // 되돌리기: 채팅 기록 표만 지움 (쌓인 채팅 기록도 사라짐)
    async down(queryInterface) {
        const existing = new Set(await queryInterface.showAllTables());
        if (existing.has(TABLES.CHAT_LOGS)) await queryInterface.dropTable(TABLES.CHAT_LOGS);
    },

    // 표·칸·목차 대조, 어긋나면 던지기만
    async verify(queryInterface, Sequelize) {
        const existing = new Set(await queryInterface.showAllTables());
        for (const [table, columns] of tableDefinitions(Sequelize)) {
            if (!existing.has(table)) throw new Error(`0036: ${table} 표가 없음`);
            await verifyColumns(queryInterface, table, columns);
        }
        for (const [table, indexes] of Object.entries(INDEXES)) {
            const present = await queryInterface.showIndex(table);
            for (const index of indexes) {
                const found = present.find((candidate) => candidate.name === index.name);
                if (!found) throw new Error(`0036: ${table}에 ${index.name} 목차가 없음`);
                if (indexFieldNames(found).join(',') !== index.fields.join(',')) {
                    throw new Error(`0036: ${index.name} 칸이 다름 (기대 [${index.fields.join(', ')}])`);
                }
                if ((found.unique === true) !== index.unique) throw new Error(`0036: ${index.name} 유일 여부가 다름`);
            }
        }
    },

    TABLES,
    INDEXES,
};
