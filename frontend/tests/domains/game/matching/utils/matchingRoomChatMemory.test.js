import { test } from "node:test"
import assert from "node:assert/strict"
import "../../../../helpers/domSetup.mjs"
import {
  loadMatchingRoomChat,
  saveMatchingRoomChat,
} from "../../../../../src/domains/game/matching/utils/matchingRoomChatMemory.js"

const ID = {
  roomId: "room-a",
  roomInstanceId: "inst-1",
  bootEpoch: "boot-1",
  authUuid: "user-1",
}

test("matchingRoomChatMemory: 같은 방·계정이면 저장 후 다시 읽음", () => {
  const lines = [{
    id: "m1",
    playerId: "user-1",
    senderName: "나",
    text: "안녕",
    sentAt: 100,
    channel: "DAY",
  }]
  saveMatchingRoomChat(ID, lines)
  assert.deepEqual(loadMatchingRoomChat(ID), lines)
})

test("matchingRoomChatMemory: 방 id가 다르면 null", () => {
  saveMatchingRoomChat(ID, [{ id: "m1", playerId: "user-1", senderName: "", text: "x", sentAt: 1, channel: "DAY" }])
  assert.equal(loadMatchingRoomChat({ ...ID, roomId: "room-b" }), null)
})

test("matchingRoomChatMemory: 201줄이면 최근 200줄만", () => {
  const lines = Array.from({ length: 201 }, (_, i) => ({
    id: `m-${i}`,
    playerId: "user-1",
    senderName: "",
    text: `말${i}`,
    sentAt: i,
    channel: "DAY",
  }))
  saveMatchingRoomChat(ID, lines)
  const loaded = loadMatchingRoomChat(ID)
  assert.equal(loaded.length, 200)
  assert.equal(loaded[0].id, "m-1")
  assert.equal(loaded[199].id, "m-200")
})