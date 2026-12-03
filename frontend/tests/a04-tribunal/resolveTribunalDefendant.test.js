import test from "node:test"
import assert from "node:assert/strict"
import { resolveTribunalDefendant } from "../../src/domains/game/ingame/utils/resolveTribunalDefendant.js"
import { mergeSourcePlayerWithPreview } from "../../src/domains/game/ingame/utils/mergeSourcePlayerWithPreview.js"
import { buildInGamePreviewPlayers } from "../../src/domains/game/ingame/utils/buildInGamePreviewPlayers.js"
import { pickInGameJobPortrait } from "../../src/domains/game/ingame/utils/pickInGameJobPortrait.js"

const PHOTO_ID = "player-profile-금빛가면"
const FRAME_ID = "player-card-베이스"

test("판 명단만 있을 때 장착 프로필·카드 테두리로 피고 카드 만듦", () => {
  const uuid = "p-equipped"
  const roster = [{
    uuid,
    nickname: "장착유저",
    alive: true,
    isConnected: true,
    themeIndex: 2,
    accountProfilePhotoId: PHOTO_ID,
    accountCardFrameId: FRAME_ID,
  }]
  const defendant = resolveTribunalDefendant(uuid, { getPlayerById: () => null, rosterPlayers: roster })
  assert.ok(defendant)
  assert.equal(defendant.id, uuid)
  assert.equal(defendant.nickname, "장착유저")
  assert.ok(
    defendant.portraitSrc.normalize("NFC").includes("금빛가면"),
    `portrait: ${defendant.portraitSrc}`,
  )
  assert.ok(defendant.frameSrc, "frameSrc missing")
  assert.notEqual(defendant.portraitSrc, pickInGameJobPortrait(0))
})

test("세션에 더미 초상화만 있어도 명단 장착 정보로 덮어씀", () => {
  const uuid = "p-enrich"
  const preview = buildInGamePreviewPlayers(1)[0]
  const sessionPlayer = mergeSourcePlayerWithPreview(
    { id: uuid, name: "보강", connected: true, alive: true, themeIndex: 1 },
    preview,
  )
  const roster = [{
    uuid,
    nickname: "보강",
    alive: true,
    isConnected: true,
    themeIndex: 1,
    accountProfilePhotoId: PHOTO_ID,
    accountCardFrameId: FRAME_ID,
  }]
  const defendant = resolveTribunalDefendant(uuid, {
    getPlayerById: (id) => (id === uuid ? sessionPlayer : null),
    rosterPlayers: roster,
  })
  assert.ok(defendant.portraitSrc.normalize("NFC").includes("금빛가면"))
  assert.ok(defendant.frameSrc)
})