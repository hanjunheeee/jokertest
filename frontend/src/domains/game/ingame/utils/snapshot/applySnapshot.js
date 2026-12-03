// 세션 스냅샷 반영 계산: 판이 있을 때 반영·빈 스토어 채우기 (상태를 안 건드리는 순수 계산)
// 스냅샷 액션과 시험이 사용
import { KNOWN_PHASES } from "../../constants/store/sessionSnapshot.js"
import { isPublicProgress } from "../store/gamePayload.js"
import { tagDayVoteSubmissionDay } from "../store/selfActed.js"
import { BAD, isNonEmptyString, isNonNegativeInteger, isPlainObject } from "./checks.js"
import { buildPlayers, readRoster } from "./roster.js"
import { buildSelf, readSelf } from "./self.js"
import { readDayFields } from "./dayFields.js"
import { goesBackward, readDayPhase, readSnapshotResultClosesAt, readVersions, readWinResult } from "./phaseFields.js"
import { normRoomSettingsSource } from "./roomSettings.js"
import { readTimerFields } from "./timerFields.js"
import { readPublicVoteReceiptCounts } from "./voteReceipts.js"

// 빈 문자열이면 null로
const orNull = (value) => (isNonEmptyString(value) ? value : null)

// 스냅샷 반영: 맞는 응답이면 { state, hostUuid } 조각, 하나라도 틀리면 current 그대로
export function applySessionSnapshotPure(current, response) {
  // 응답 성공·단계·날짜
  if (!isPlainObject(response)) return current
  if (response.ok !== true) return current
  if (typeof response.phase !== "string" || !KNOWN_PHASES.has(response.phase)) return current
  if (!isNonNegativeInteger(response.dayIndex)) return current

  // 지금 판과 같은 판
  if (!current.gameId || !current.state) return current
  if (!isNonEmptyString(current.gameId) || !isNonEmptyString(response.gameId)) return current
  if (response.gameId !== current.gameId) return current

  // 명단·본인
  const roster = readRoster(response.players, current.state.players)
  if (roster === BAD) return current
  const allies = readSelf(response.self, roster, current.state.self?.uuid)
  if (allies === BAD) return current

  // 밤 결과·낮 투표 판정·재판 (이 단계에서 안 받는 칸은 그 칸만 버림, 밤엔 낮 투표 판정만 받음)
  const day = readDayFields(response, roster)
  if (day === BAD) return current

  // 승패·낮 단계·낮/밤 차례 타이머·역행
  const winResult = readWinResult(response)
  if (winResult === BAD) return current
  const dayPhase = readDayPhase(response)
  if (dayPhase === BAD) return current
  const timer = readTimerFields(response, current.state)
  if (timer === BAD) return current
  if (goesBackward(current.state, response)) return current

  // 참여 버전·본인 진행 순번
  const versions = readVersions(response, current.state)
  if (versions === BAD) return current

  const publicVoteReceiptCounts = readPublicVoteReceiptCounts(response, roster)
  if (publicVoteReceiptCounts === BAD) return current

  // 새 판 상태
  const hostUuid = orNull(response.hostUuid)
  const { dayVoteResolution } = day
  const nextState = {
    id: response.gameId,
    phase: response.phase,
    dayIndex: response.dayIndex,
    dayPhase,
    dayPhaseDeadline: timer.dayPhaseDeadline,
    nightTurnRole: timer.nightTurnRole,
    nightTurnDeadline: timer.nightTurnDeadline,
    tribunalDeadline: timer.tribunalDeadline,
    // 5초 당김 중이면 그 표시도 (새로고침 뒤 "[5초 뒤 마감]" 글·시간 바 펼침)
    ...(timer.phaseSettle ? { phaseSettle: timer.phaseSettle } : {}),
    hostUuid,
    roomId: orNull(response.roomId),
    roomInstanceId: orNull(response.roomInstanceId),
    bootEpoch: orNull(response.bootEpoch),
    roomCode: orNull(response.roomCode),
    roomSettingsSource: normRoomSettingsSource(response.roomSettingsSource),
    participationRevision: versions.participationRevision,
    selfProgressSeq: versions.selfProgressSeq,
    players: buildPlayers(response.players, current.state.players),
    self: tagDayVoteSubmissionDay(buildSelf(response.self, allies), response.dayIndex),
    tribunal: day.tribunal,
    winResult,
    resultClosesAt: readSnapshotResultClosesAt(response, current.state),
    nightResult: day.nightResult,
    dayVoteResolution,
    dayVoteRound: dayVoteResolution?.round ?? 1,
    ...(isPublicProgress(response.progress) ? { progress: { ...response.progress } } : {}),
    publicVoteReceiptCounts,
  }

  return { state: nextState, hostUuid }
}

// 빈 스토어 채우기: 응답의 판·명단·본인으로 씨앗을 만들고 반영 (틀리면 null)
export function bootstrapSessionSnapshotPure(response) {
  // 씨앗 만들 재료(판 id·명단·본인 uuid)가 있어야 함
  if (!isPlainObject(response)) return null
  if (!isNonEmptyString(response.gameId)) return null
  if (!Array.isArray(response.players) || response.players.length === 0) return null
  if (!isPlainObject(response.self)) return null
  if (!isNonEmptyString(response.self.uuid)) return null

  // 명단·본인 uuid만 든 씨앗에 반영, 검사를 통과해야 채움
  const seed = {
    gameId: response.gameId,
    state: {
      id: response.gameId,
      players: response.players.map((player) => ({ uuid: player?.uuid })),
      self: { uuid: response.self.uuid },
    },
  }
  const patch = applySessionSnapshotPure(seed, response)
  if (patch === seed) return null
  return { gameId: response.gameId, ...patch }
}
