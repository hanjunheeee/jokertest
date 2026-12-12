// 우리 배너 표(ad_banners) 모델, 그림 파일·종류·누르면 가는 주소·기간·켜짐
// models/index.js가 읽음, 관리자 배너 서비스가 쓰고 services/ops/adBanners.js가 사용자에게 내어 줌 (마이그레이션 0035)
module.exports = (sequelize, DataTypes) => {
  const AdBanner = sequelize.define('AdBanner', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    title: { type: DataTypes.STRING(40), allowNull: false },
    image_data: { type: DataTypes.BLOB('medium'), allowNull: false },
    // image/png·image/jpeg·image/webp·image/gif
    image_type: { type: DataTypes.STRING(20), allowNull: false },
    // null이면 눌러도 아무 일 없음
    link_url: { type: DataTypes.STRING(500), allowNull: true },
    starts_at: { type: DataTypes.DATE, allowNull: true },
    ends_at: { type: DataTypes.DATE, allowNull: true },
    is_active: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    created_by_admin_id: { type: DataTypes.UUID, allowNull: true },
    created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  }, {
    tableName: 'ad_banners',
    timestamps: false,
  });
  return AdBanner;
};
