// 공개 득표 수: 누가 누굴 찍었는지는 안 보이고, 받은 표(낮) / 피고 유죄표(재판)만
// 스냅샷·session_self_progress가 사용
const { getDayPhase } = require('../phase/day/state')
const { DAY_PHASES } = require('../phase/day/constants')
const { getDayVoterUuids } = require('../phase/day/ballots')
const { buildTribunalBallotSnap, tallyTribunalBallots } = require('../phase/tribunal/ballots')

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

    if (session.phase === 'TRIBUNAL' && session.tribunal?.resolved !== true) {
        const defendantUuid = session.tribunal.defendantUuid
        if (typeof defendantUuid !== 'string' || defendantUuid.length === 0) return null
        const snapshot = buildTribunalBallotSnap(session, session.tribunal)
        const { counts } = tallyTribunalBallots(snapshot, defendantUuid)
        if (counts.guilty <= 0) return Object.create(null)
        return { [defendantUuid]: counts.guilty }
    }

    return null
}

module.exports = {
    buildPublicVoteReceiptCounts,
}