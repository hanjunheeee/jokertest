// 의사 이름 한 가지 시험: 화면 글(밤 행동·시간 바·상점·입기 창·서고)에 옛 이름 "주치의"·"치료"가 없고, 상품 id·그림 경로는 그대로
// 산 사람 보유 목록이 안 깨지게 id는 서버 상품표와 맞는지까지 봄 (사용자 결정 2026-12-12 "의사로 확정")
import test from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import { createRequire } from "node:module"
import { fileURLToPath } from "node:url"

const require = createRequire(import.meta.url)
const backendCatalog = require("../../../backend/services/economy/catalog.js")
const backendEconomy = require("../../../backend/services/economy/constants.js")
const backendAchievements = require("../../../backend/services/achievement/definitions.js")

const { getInGameNightActionLabel } = await import("../../src/domains/game/ingame/constants/actions/ingameActionPanel.js")
const { selectInGameTimebarStatusLabel } = await import("../../src/domains/game/ingame/utils/selectInGameTimebarStatusMessage.js")
const { getRoleRevealDisplay } = await import("../../src/domains/game/ingame/constants/roleReveal/ingameRoleRevealData.js")
const { SKIN_STORE_ITEMS } = await import("../../src/domains/store/constants/storeItems.js")
const { SKIN_CARD_WEAR_CATALOG, getSkinItemsForJob, getDefaultSkinIdForJob } = await import("../../src/domains/user/constants/skinCardWear/skinCardWearCatalog.js")
const { INVITED_GUESTS_JOB_CATALOG } = await import("../../src/domains/library/content/invitedGuests/jobCatalog.js")
const { INVITED_GUESTS_JOB_CHALLENGES } = await import("../../src/domains/library/content/invitedGuests/jobChallenges.js")

const OLD_WORDS = /주치의|치료/
// URL.pathname은 Windows에서 "/D:/…"가 되어 파일을 못 찾음 → fileURLToPath
const PUBLIC_DIR = fileURLToPath(new URL("../../public", import.meta.url))
const FORBIDDEN_RECORDS_MD = new URL("../../src/domains/library/content/forbiddenRecords/기억의서고-금지된기록-스크립트.md", import.meta.url)

// 화면 경로 → 실제 public 파일이 있는지 (경로는 NFD로 들고 있어 그대로 이어 붙임)
const publicFileExists = (src) => fs.existsSync(`${PUBLIC_DIR}${src}`) || fs.existsSync(`${PUBLIC_DIR}${src.normalize("NFC")}`)

test("의사 밤 행동: 단추 글·시간 바 글 모두 \"보호\" (\"치료\" 아님)", () => {
  for (const dayIndex of [0, 1, 3]) {
    assert.equal(getInGameNightActionLabel("DOCTOR", dayIndex), "보호")
    const label = selectInGameTimebarStatusLabel({ phase: "NIGHT", dayIndex, nightTurnRole: "DOCTOR" })
    assert.equal(label, "[밤 - 보호]")
  }
  assert.match(getRoleRevealDisplay("DOCTOR").description, /보호/)
})

test("사용자에게 보이는 글 모음에 \"주치의\"·\"치료\"가 없음 (상점 스킨·입기 창·서고 이야기·도전 보상)", () => {
  const visible = [
    ...SKIN_STORE_ITEMS.flatMap((item) => [item.name, item.grade, item.description]),
    ...SKIN_CARD_WEAR_CATALOG.map((item) => item.name),
    ...Object.values(INVITED_GUESTS_JOB_CATALOG).flatMap((job) => [job.jobName, job.description]),
    ...Object.values(INVITED_GUESTS_JOB_CHALLENGES).flat().flatMap((step) => [step.label, ...step.rewards.map((reward) => reward.label ?? "")]),
    ...["JOKER", "CITIZEN", "DOCTOR", "GUARD", "WITCH_HUNTER"].flatMap((role) => Object.values(getRoleRevealDisplay(role))),
    fs.readFileSync(FORBIDDEN_RECORDS_MD, "utf8"),
  ]
  const bad = visible.filter((text) => OLD_WORDS.test(text))
  assert.deepEqual(bad, [])
})

test("의사 스킨: 화면 이름은 \"의사-미스테리\"·등급 \"의사\", id·그림 경로는 옛 파일 이름 그대로이고 파일이 실제로 있음", () => {
  const doctorSkin = SKIN_STORE_ITEMS.find((item) => item.id === "player-skin-주치의-미스테리")
  assert.ok(doctorSkin, "산 사람 보유 id가 사라짐")
  assert.equal(doctorSkin.name, "의사-미스테리")
  assert.equal(doctorSkin.grade, "의사")
  assert.ok(publicFileExists(doctorSkin.icon), `그림 없음: ${doctorSkin.icon}`)
  assert.ok(publicFileExists(doctorSkin.iconZoom), `그림 없음: ${doctorSkin.iconZoom}`)
})

test("상점 스킨 id는 서버 상품표 스킨 id와 하나도 안 다름 (이름만 바꿔 id가 바뀌면 산 것이 안 보임)", () => {
  const serverSkinIds = backendCatalog.ALL_ITEMS.filter((item) => item.type === backendCatalog.ITEM_TYPES.SKIN).map((item) => item.id).sort()
  assert.deepEqual(SKIN_STORE_ITEMS.map((item) => item.id).sort(), serverSkinIds)
})

test("입기 창: 의사 칸에 기본 스킨 \"의사\"와 산 스킨 둘 다 들어가고, 기본 스킨 id는 서버가 공짜로 끼워 주는 id와 같음", () => {
  const doctorSkins = getSkinItemsForJob("doctor")
  assert.deepEqual(doctorSkins.map((item) => [item.id, item.name]), [
    ["basic-skin-주치의", "의사"],
    ["player-skin-주치의-미스테리", "의사-미스테리"],
  ])
  assert.deepEqual([getDefaultSkinIdForJob("doctor")], backendEconomy.FREE_SKINS_BY_SLOT.JOB_SKIN_DOCTOR)
  for (const item of doctorSkins) assert.ok(publicFileExists(item.standingSrc), `그림 없음: ${item.standingSrc}`)
})

test("의사 30승 보상 테두리: 화면 글은 \"의사 프로필 테두리\", 서버 보상 id는 상품표에 있는 옛 id 그대로", () => {
  const reward = INVITED_GUESTS_JOB_CHALLENGES.doctor.find((step) => step.id === "doctor-win-30").rewards[0]
  assert.equal(reward.label, "의사 프로필 테두리")
  assert.ok(publicFileExists(reward.icon), `그림 없음: ${reward.icon}`)

  const serverReward = backendAchievements.getAchievementDefinition("doctor-win-30").rewards[0]
  assert.equal(serverReward.itemId, "profile-border-주치의")
  assert.ok(backendCatalog.getCatalogItem(serverReward.itemId), "보상 테두리가 상품표에 없음")
})
