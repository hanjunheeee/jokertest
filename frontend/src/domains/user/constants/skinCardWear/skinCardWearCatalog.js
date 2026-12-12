// 스킨·카드 입기 창의 아이템 목록 (기본·상점·카드)
// 입기 창 목록·선택 훅, 게임 직업 공개 화면이 씀
import { SKIN_STORE_ITEMS, toSkinDisplayName } from "../../../store/constants/storeItems.js"
import { INVITED_GUESTS_JOB_SPREAD_META } from "../../../../shared/constants/jobSpreadMeta.js"

const BASIC_STANDING_DIR = "/shopItem/basic/jobs-standing"
const BASIC_CLOSEUP_DIR = "/shopItem/basic/jobs-closeup"
const PLAYER_CARD_ALIVE_DIR = "/shopItem/player-card/playerframe-alive"

// 상점 스킨 등급(화면 직업 이름) → 직업 id
const JOB_GRADE_TO_ID = {
  귀족: "noble",
  광대: "clown",
  의사: "doctor",
  경비원: "guard",
  마녀사냥꾼: "witchHunter",
}

const BASIC_SKIN_STEMS = [
  "귀족1",
  "귀족2",
  "귀족3",
  "광대1",
  "광대2",
  "경비원1",
  "경비원2",
  "주치의",
  "마녀사냥꾼",
]

const PLAYER_CARD_VARIANTS = [
  "베이스",
  "가고일",
  "가면",
  "그레이",
  "모래시계",
  "보석",
  "사슬",
  "악마",
  "왕관",
]

function resolveBasicJobId(stem) {
  if (stem.startsWith("귀족")) return "noble"
  if (stem.startsWith("광대")) return "clown"
  if (stem.startsWith("경비원")) return "guard"
  if (stem.startsWith("주치의")) return "doctor"
  if (stem.startsWith("마녀")) return "witchHunter"
  return null
}

function resolveBasicCloseupSrc(stem) {
  return `${BASIC_CLOSEUP_DIR}/${stem}_클로즈업.webp`.normalize("NFD")
}

function createBasicSkinItem(stem) {
  const standingSrc = `${BASIC_STANDING_DIR}/${stem}.webp`.normalize("NFD")
  const closeupSrc = resolveBasicCloseupSrc(stem)

  return {
    id: `basic-skin-${stem}`,
    itemType: "skin",
    source: "basic",
    jobId: resolveBasicJobId(stem),
    name: toSkinDisplayName(stem),
    listIcon: closeupSrc,
    standingSrc,
    closeupSrc,
  }
}

function mapPremiumSkinItem(item) {
  return {
    id: item.id,
    itemType: "skin",
    source: "premium",
    jobId: JOB_GRADE_TO_ID[item.grade] ?? null,
    name: item.name,
    listIcon: item.icon,
    standingSrc: item.iconZoom ?? item.icon,
    closeupSrc: item.icon,
  }
}

function createPlayerCardItem(variant) {
  const frameSrc =
    `${PLAYER_CARD_ALIVE_DIR}/인게임-플레이어프레임(${variant}).webp`.normalize("NFD")

  return {
    id: `player-card-${variant}`,
    itemType: "card",
    source: "card",
    jobId: null,
    name: variant,
    listIcon: frameSrc,
    frameSrc,
  }
}

export const SKIN_CARD_WEAR_JOB_TABS = INVITED_GUESTS_JOB_SPREAD_META.map(({ jobKey, jobLabel }) => ({
  id: jobKey,
  jobLabel,
}))

export const SKIN_CARD_WEAR_CATALOG = [
  ...BASIC_SKIN_STEMS.map(createBasicSkinItem),
  ...SKIN_STORE_ITEMS.map(mapPremiumSkinItem),
  ...PLAYER_CARD_VARIANTS.map(createPlayerCardItem),
]

export const SKIN_CARD_WEAR_DEFAULT_CARD_FRAME_ID = "player-card-베이스"

export function getSkinCardWearItemById(id) {
  return SKIN_CARD_WEAR_CATALOG.find((item) => item.id === id)
}

export function getSkinItemsForJob(jobId) {
  return SKIN_CARD_WEAR_CATALOG.filter(
    (item) => item.itemType === "skin" && item.jobId === jobId,
  )
}

export function getPlayerCardItems() {
  return SKIN_CARD_WEAR_CATALOG.filter((item) => item.itemType === "card")
}

export function getDefaultSkinIdForJob(jobId) {
  return SKIN_CARD_WEAR_CATALOG.find(
    (item) => item.itemType === "skin" && item.source === "basic" && item.jobId === jobId,
  )?.id
}

export function buildDefaultSkinsByJob() {
  return Object.fromEntries(
    SKIN_CARD_WEAR_JOB_TABS.flatMap(({ id }) => {
      const skinId = getDefaultSkinIdForJob(id)
      return skinId ? [[id, skinId]] : []
    }),
  )
}

export function resolveWearPreview({
  selectedItem,
  activeJobId,
  previewMode,
  draftSkinsByJob,
  draftCardFrameId,
}) {
  const fallbackSkinId = getDefaultSkinIdForJob(activeJobId)
  const draftSkinId = draftSkinsByJob[activeJobId] ?? fallbackSkinId
  const draftSkin = getSkinCardWearItemById(draftSkinId)
  const draftCard = getSkinCardWearItemById(draftCardFrameId)
  const defaultCard = getSkinCardWearItemById(SKIN_CARD_WEAR_DEFAULT_CARD_FRAME_ID)

  if (previewMode === "skin") {
    const skin =
      selectedItem?.itemType === "skin" && selectedItem.jobId === activeJobId
        ? selectedItem
        : draftSkin

    return {
      mode: "skin",
      standingSrc: skin?.standingSrc ?? null,
    }
  }

  const skin =
    selectedItem?.itemType === "skin" && selectedItem.jobId === activeJobId
      ? selectedItem
      : draftSkin
  const card =
    selectedItem?.itemType === "card" ? selectedItem : draftCard ?? defaultCard

  return {
    mode: "card",
    portraitSrc: skin?.closeupSrc ?? skin?.standingSrc ?? null,
    frameSrc: card?.frameSrc ?? defaultCard?.frameSrc ?? null,
  }
}

export function isItemEquipped(item, appliedSkinsByJob, appliedCardFrameId) {
  if (item.itemType === "card") return appliedCardFrameId === item.id
  if (item.itemType === "skin" && item.jobId) return appliedSkinsByJob[item.jobId] === item.id
  return false
}
