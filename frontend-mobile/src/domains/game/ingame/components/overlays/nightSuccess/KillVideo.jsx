// 암살 영상 창: 투명 합성 캔버스 + 숨긴 원본 영상 + 영상 하단 글 (PC InGameNightSuccessKillVideo와 동일 구조)
import { useNightSuccessKillVideo } from "@/domains/game/ingame/hooks/useNightSuccessKillVideo.js"
import {
    HIDDEN_VIDEO_STYLE,
    STACKED_CANVAS_CLASS,
} from "@/domains/game/ingame/utils/ingameStackedAlphaPlayback.js"
import {
    INGAME_KILL_REVEAL_RETRY_SURFACE_ATTR,
    INGAME_KILL_REVEAL_SKIP_LABEL,
    REVEAL_BACKDROP_CLASS,
    KILL_REVEAL_STAGE_CLASS,
    KILL_REVEAL_LAYOUT_REV,
    KILL_REVEAL_CANVAS_WRAP_CLASS,
    KILL_REVEAL_MESSAGE_OVERLAY_CLASS,
    KILL_REVEAL_RETRY_SURFACE_CLASS,
    MSG_CLASS,
    REVEAL_SKIP_BTN_CLASS,
} from "@/domains/game/ingame/constants/ingameKillReveal.js"

export default function KillVideo({ eventId, src, finish, message = null }) {
    const {
        videoRef, canvasRef, status, handleEnded, handleError, handleSkip, handleRetry,
    } = useNightSuccessKillVideo({ eventId, src, finish })

    return (
        <div
            className={REVEAL_BACKDROP_CLASS}
            data-ingame-night-success-kill=""
            data-kill-reveal-layout-rev={KILL_REVEAL_LAYOUT_REV}
        >
            <div className={KILL_REVEAL_STAGE_CLASS}>
                <div className={KILL_REVEAL_CANVAS_WRAP_CLASS}>
                    <canvas
                        ref={canvasRef}
                        className={STACKED_CANVAS_CLASS}
                        data-ingame-night-success-canvas=""
                    />
                    {message ? (
                        <div className={KILL_REVEAL_MESSAGE_OVERLAY_CLASS}>
                            <p className={MSG_CLASS} role="status" data-ingame-dawn-report-message="">
                                {message}
                            </p>
                        </div>
                    ) : null}
                </div>
                <video
                    ref={videoRef}
                    src={src}
                    muted
                    playsInline
                    preload="auto"
                    onEnded={handleEnded}
                    onError={handleError}
                    style={HIDDEN_VIDEO_STYLE}
                    aria-hidden="true"
                    data-ingame-night-success-source-video=""
                />
                {status === "retry" ? (
                    <>
                        <div
                            role="button"
                            tabIndex={0}
                            aria-label="화면을 눌러 다시 재생"
                            {...{ [INGAME_KILL_REVEAL_RETRY_SURFACE_ATTR]: "" }}
                            onClick={handleRetry}
                            onKeyDown={(event) => {
                                if (event.key === "Enter" || event.key === " ") handleRetry()
                            }}
                            className={KILL_REVEAL_RETRY_SURFACE_CLASS}
                        />
                        <button type="button" className={REVEAL_SKIP_BTN_CLASS} onClick={handleSkip}>
                            {INGAME_KILL_REVEAL_SKIP_LABEL}
                        </button>
                    </>
                ) : null}
                {status === "watchdog" ? (
                    <button type="button" className={REVEAL_SKIP_BTN_CLASS} onClick={handleSkip}>
                        {INGAME_KILL_REVEAL_SKIP_LABEL}
                    </button>
                ) : null}
            </div>
        </div>
    )
}