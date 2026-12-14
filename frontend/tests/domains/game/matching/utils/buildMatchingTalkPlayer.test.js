import "../../../../helpers/domSetup.mjs"
import { test } from "node:test"
import assert from "node:assert/strict"

const { buildMatchingTalkPlayer } = await import(
  "../../../../../src/domains/game/matching/utils/buildMatchingTalkPlayer.js"
)

test("buildMatchingTalkPlayer: 방 명단 외형 id를 TalkAvatar에 넘김", () => {
  const player = buildMatchingTalkPlayer({
    uuid: "u1",
    nickname: "가람",
    accountProfilePhotoId: "player-profile-기사",
    accountProfileBorderId: "player-profileborder-백작",
  })
  assert.equal(player.accountProfilePhotoId, "player-profile-기사")
  assert.equal(player.accountProfileBorderId, "player-profileborder-백작")
})

test("buildMatchingTalkPlayer: 내 자리는 지갑 장착 프로필이 우선", () => {
  const player = buildMatchingTalkPlayer(
    {
      uuid: "me",
      nickname: "나",
      accountProfilePhotoId: "player-profile-평민",
      accountProfileBorderId: "player-profileborder-평민",
    },
    {
      myUuid: "me",
      loadout: {
        selectedProfilePhotoId: "player-profile-금빛가면",
        selectedProfileBorderId: "player-profileborder-황제",
      },
    },
  )
  assert.equal(player.accountProfilePhotoId, "player-profile-금빛가면")
  assert.equal(player.accountProfileBorderId, "player-profileborder-황제")
})