import { test } from "node:test"
import assert from "node:assert/strict"
import {
  appendMatchingRoomChatMessage,
  createMatchingRoomChatMessage,
  loadMatchingRoomChatMessages,
  matchingRoomChatStorageKey,
} from "../../../../../src/domains/game/matching/utils/matchingRoomChatLocal.js"

const memory = new Map()

test("matchingRoomChatStorageKey: roomId 없으면 null", () => {
  assert.equal(matchingRoomChatStorageKey({ roomId: "" }), null)
})

test("matchingRoomChatStorageKey: 방·인스턴스·부팅으로 키 생성", () => {
  const key = matchingRoomChatStorageKey({ roomId: "r1", roomInstanceId: "i1", bootEpoch: "b1" })
  assert.match(key, /^joker:matching-room-chat:v1:r1:i1:b1$/)
})

test("create·append·load: 내 메시지 localStorage에 남음", () => {
  globalThis.localStorage = {
    getItem: (k) => (memory.has(k) ? memory.get(k) : null),
    setItem: (k, v) => memory.set(k, v),
    removeItem: (k) => memory.delete(k),
  }

  const key = matchingRoomChatStorageKey({ roomId: "r2", roomInstanceId: "i2", bootEpoch: "b2" })
  const msg = createMatchingRoomChatMessage({
    playerId: "me",
    senderName: "테스터",
    text: "안녕",
    sentAt: 1000,
  })
  assert.ok(msg)
  appendMatchingRoomChatMessage(key, [], msg)
  const loaded = loadMatchingRoomChatMessages(key)
  assert.equal(loaded.length, 1)
  assert.equal(loaded[0].text, "안녕")
  assert.equal(loaded[0].playerId, "me")
  assert.equal(loaded[0].channel, "DAY")

  delete globalThis.localStorage
  memory.clear()
})