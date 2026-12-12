// 공개 득표 수: 낮 투표 중 받은 표 수만 (누가 누굴 찍었는지는 안 보임)
// 스냅샷·session_self_progress가 사용, 재판 유죄 수는 안 실음 (화면에 안 그리고 사용자 결정 C-002로 숨기는 값)
const { getDayPhase } = require('../phase/day/state')
const { DAY_PHASES } = require('../phase/day/constants')
const { getDayVoterUuids } = require('../phase/day/ballots')

function buildPublicVoteReceiptCounts(session) {
    if (!session) return null

    if (session.phase === 'DAY' && getDayPhase(session) === DAY_PHASES.VOTE) {
        const counts = Object.create(null)
        for (const voterUuid of getDayVoterUuids(session)) {
            const target = session.dayVotes.get(voterUuid)
            if (typeof target === 'string' && target.length > 0) {
                counts[target] = (counts[target] ?? 0) + 1
            }
        }
        return counts
    }

    return null
}

module.exports = {
    buildPublicVoteReceiptCounts,
}