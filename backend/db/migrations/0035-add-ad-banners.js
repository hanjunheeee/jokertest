'use strict';

// 우리 배너 표 마이그레이션, 관리자가 올린 광고 배너(그림·누르면 가는 주소·기간·켜짐) 표(ad_banners) 새로
// scripts/migrate-db.js 목록이 씀, 관리자 배너 서비스가 쓰고 모바일 하단 광고 줄이 /ads/banners로 읽음
// 없는 표만 만듦 (다시 돌려도 안전), down은 이 표만 지움

const TABLES = Object.freeze({
    AD_BANNERS: 'ad_banners',
});

// 표 정의
const tableDefinitions = (Sequelize) => [
    [TABLES.AD_BANNERS, {
        id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true, allowNull: false },
        // 관리자가 알아보는 이름 (화면 읽기 프로그램이 읽는 그림 설명으로도 씀)
        title: { type: Sequelize.STRING(40), allowNull: false },
        // 그림 파일 그대로 (바깥 주소를 안 쓰려고 우리 서버가 내어 줌, 크기 상한은 서비스가 봄)
        image_data: { type: Sequelize.BLOB('medium'), allowNull: false },
        // image/png·image/jpeg·image/webp·image/gif (파일 머리 바이트로 정함)
        image_type: { type: Sequelize.STRING(20), allowNull: false },
        // https 주소만, 없으면 눌러도 아무 일 없음
        link_url: { type: Sequelize.STRING(500), allowNull: true },
        starts_at: { type: Sequelize.DATE, allowNull: true },
        ends_at: { type: Sequelize.DATE, allowNull: true },
        is_active: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true },
        // 만든 관리자 id, 관리자 지워도 배너 남게 외래 키 안 검 (coupons와 같음)
        created_by_admin_id: { type: Sequelize.UUID, allowNull: true },
        created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.NOW },
        updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.NOW },
    }],
];

// 표 하나 칸 대조 (NULL 허용·기본 키까지)
const verifyColumns = async (queryInterface, table, columns) => {
    const described = await queryInterface.describeTable(table);
    for (const [column, definition] of Object.entries(columns)) {
        const actual = described[column];
        if (!actual) throw new Error(`0035: ${table}.${column} 칸이 없음`);
        if (actual.allowNull !== undefined && actual.allowNull !== (definition.allowNull !== false)) {
            throw new Error(`0035: ${table}.${column} NULL 허용이 다름`);
        }
        if (definition.primaryKey && actual.primaryKey !== undefined && actual.primaryKey !== true) {
            throw new Error(`0035: ${table}.${column}이 기본 키가 아님`);
        }
    }
};

module.exports = {
    name: '0035-add-ad-banners',

    async up(queryInterface, Sequelize) {
        const existing = new Set(await queryInterface.showAllTables());
        for (const [table, columns] of tableDefinitions(Sequelize)) {
            if (!existing.has(table)) await queryInterface.createTable(table, columns);
        }
    },

    // 되돌리기: 배너 표만 지움 (올린 배너도 사라짐)
    async down(queryInterface) {
        const existing = new Set(await queryInterface.showAllTables());
        if (existing.has(TABLES.AD_BANNERS)) await queryInterface.dropTable(TABLES.AD_BANNERS);
    },

    // 표·칸 대조
    async verify(queryInterface, Sequelize) {
        const existing = new Set(await queryInterface.showAllTables());
        for (const [table, columns] of tableDefinitions(Sequelize)) {
            if (!existing.has(table)) throw new Error(`0035: ${table} 표가 없음`);
            await verifyColumns(queryInterface, table, columns);
        }
    },

    TABLES,
};
