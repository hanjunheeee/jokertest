// 경제 경로 권한 미들웨어 파일, 본인 확인(requireSelf) · 관리자 지급 권한(requireEconomyAdmin)
// routes/economy.routes.js가 verifyToken 뒤에 둠 (계정 role은 services/user.js로 읽음)
const { createError } = require("../utils/appError");
const userService     = require("../services/user");
const { isProduction } = require("../config/nodeEnv");

// 남의 지갑·소유품·거래 내역 못 보게 막기 (경로에 userId 없으면 로그인만 봄)
const requireSelf = (req, res, next) => {
    // 토큰에 uuid 없으면 로그인 안 한 걸로 봄
    const authenticatedUuid = req.user?.uuid;
    if (typeof authenticatedUuid !== "string" || authenticatedUuid.length === 0) {
        return next(createError("로그인이 필요합니다.", 401));
    }
    // 경로 계정이 본인이 아니면 403
    if (req.params.userId !== undefined && authenticatedUuid !== req.params.userId) {
        return next(createError("다른 계정의 경제 데이터에 접근할 수 없습니다.", 403, "ECONOMY_FORBIDDEN"));
    }
    next();
};

// 관리자 보상 지급 권한: DB 계정 role이 ADMIN이거나, 운영 아닐 때 QA면 통과 (토큰 role 말고 지금 DB 값 봄)
// QA 지급은 시험용이라 운영에선 막음
// next()는 try 밖 (처리기에서 난 오류가 다시 catch로 와서 next 두 번 부르는 일 막기)
const requireEconomyAdmin = async (req, res, next) => {
    let actingAccount;
    try {
        actingAccount = await userService.findByUuid(req.user.uuid);
    } catch (error) {
        // 빈 값 오류여도 지급 처리기로 안 넘어가게 이 경로 건너뜀 ('route')
        return next(error || "route");
    }
    // 계정 못 찾아도 권한 없음으로 403
    const qaAllowed = process.env.NODE_ENV !== "production" && actingAccount?.role === "QA";
    if (!actingAccount || (actingAccount.role !== "ADMIN" && !qaAllowed)) {
        return next(createError("권한이 없습니다.", 403, "ECONOMY_ADMIN_ONLY"));
    }
    // 운영은 기본 닫음: 게임 로그인만으로 재화 찍기 막기, 관리자 서버 지갑 조정(OTP·기록 있음)만 씀 (보안 조사 2026-12-17 M2)
    if (!isEconomyAdminGrantOpen()) {
        return next(createError("이 서버에서는 쓸 수 없는 기능입니다.", 403, "ECONOMY_ADMIN_GRANT_DISABLED"));
    }
    return next();
};

// 지급 통로 열림 여부: 운영 아니면 늘 열림, 운영이면 ECONOMY_ADMIN_GRANT_ENABLED=1일 때만
// 예 NODE_ENV=production + 값 없음 → false / 값 "1" → true / NODE_ENV=development → true
const isEconomyAdminGrantOpen = (env = process.env) =>
    !isProduction(env) || env.ECONOMY_ADMIN_GRANT_ENABLED === "1";

module.exports = {
    requireSelf,
    requireEconomyAdmin,
    isEconomyAdminGrantOpen,
};
