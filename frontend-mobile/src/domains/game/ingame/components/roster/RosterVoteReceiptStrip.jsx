// 받은 표 수만큼 투표지 그림 나열 (프로필 아래)
import PublicAsset from "@/shared/ui/PublicAsset.jsx"
import { MOBILE_ROSTER_VOTE_RECEIPT_SRC } from "@m/domains/game/ingame/constants/roster/mobileRosterAssets.js"

const ICON_CLASS = "h-[0.9rem] w-[0.9rem] shrink-0 select-none object-contain"

export default function RosterVoteReceiptStrip({ count = 0 }) {
    if (!Number.isInteger(count) || count <= 0) return null

    return (
        <div
            className="mt-0.5 flex flex-nowrap items-center justify-start gap-0.5"
            data-roster-vote-receipts=""
            aria-hidden
        >
            {Array.from({ length: count }, (_, index) => (
                <PublicAsset
                    key={index}
                    src={MOBILE_ROSTER_VOTE_RECEIPT_SRC}
                    alt=""
                    className={ICON_CLASS}
                />
            ))}
        </div>
    )
}