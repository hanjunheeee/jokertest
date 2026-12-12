// 대기방 화면: 배경·팝업(방 이름·앉은 수/정원·자리)·인원 머리말·뒤로/친구 초대·방장 버튼·강퇴 창·설정 편집·채팅(남의 말 신고)
// /game-matching 라우트가 씀, 값과 동작은 모두 useMatchingPage에서 받음
import { Navigate } from "react-router-dom"
import { useInGameStore } from "@/domains/game/ingame/store/ingameStore.js"
import { hasCurrentInGame, shouldLeaveMatchingForInGame } from "../utils/shouldLeaveMatchingForInGame.js"
import MatchingBackground from "../components/MatchingBackground.jsx"
import MatchingPartyHeader from "../components/MatchingPartyHeader.jsx"
import MatchingPageControls from "../components/MatchingPageControls.jsx"
import MatchingRoomPanelArea from "../components/MatchingRoomPanelArea.jsx"
import { useMatchingPage } from "../hooks/useMatchingPage.js"
import { UI_REVEAL_TRANSITION } from "@/shared/constants/pageTransitions.js"
import FriendListToggleButton from "@/domains/lobby/components/friendList/FriendListToggleButton.jsx"
import FriendInviteModalShell from "../components/friendInvite/FriendInviteModalShell.jsx"
import FriendInviteModalContent from "../components/friendInvite/FriendInviteModalContent.jsx"
import RoomSettingsResultNotice from "../components/RoomSettingsResultNotice.jsx"
import SettingKickPlayerModalContent from "@/domains/game/ingame/components/controls/kickPlayer/SettingKickPlayerModalContent.jsx"
import SettingKickPlayerModalShell from "@/domains/game/ingame/components/controls/kickPlayer/SettingKickPlayerModalShell.jsx"
import MatchingHostActionButtons from "../components/MatchingHostActionButtons.jsx"
import SettingsPendingNotice from "../components/settingsEdit/SettingsPendingNotice.jsx"
import SettingsEditOverlay from "../components/settingsEdit/SettingsEditOverlay.jsx"
import MatchingChatToggleButton from "../components/MatchingChatToggleButton.jsx"
import InGameChatCloseupOverlay from "@/domains/game/ingame/components/chat/InGameChatCloseupOverlay.jsx"
import { MatchingRoomPlayerSessionProvider } from "../components/chat/MatchingRoomPlayerSessionProvider.jsx"
import { useMatchingRoomChatPanel } from "../hooks/useMatchingRoomChatPanel.js"
import ReportDialog from "@/domains/report/components/ReportDialog.jsx"
import {
  MATCHING_RIGHT_ACTIONS_ROW_CLASS,
  MATCHING_RIGHT_ACTION_BTN_CLASS,
  MATCHING_RIGHT_ACTION_BTN_IMG_CLASS,
} from "../constants/matchingPageControlsLayout.js"
export default function GameMatchingPage() {
  const activeInGame = useInGameStore((s) => shouldLeaveMatchingForInGame(s.gameId, s.state))
  // 끝난 판(ENDED)이라도 지금 판이 있으면 목록으로 안 보냄: 시작 직후 끝난 판은 인게임 이동 뒤 결과 화면으로 감
  const hasGame = useInGameStore((s) => hasCurrentInGame(s.gameId, s.state))
  const pageState = useMatchingPage()
  const matchingChat = useMatchingRoomChatPanel()
  if (activeInGame) return <Navigate to="/ingame" replace />
  if (!pageState.canStayOnMatchingPage) return hasGame ? null : <Navigate to="/multiplay" replace />

  const {
    uiVisible,
    waitingMessage,
    roomCodeOpen,
    openRoomCode,
    closeRoomCode,
    slots,
    roomCode,
    partyCount,
    partyMax,
    roomTitle,
    isHost,
    isReady,
    isSettingReady,
    toggleReady,
    isStarting,
    startLockedReason,
    isRoomVerified,
    startGame,
    deleteRoom,
    isDeleting,
    canViewRoomCode,
    startBlockedMessage,
    dismissStartBlockedMessage,
    handleBack,
    settingsOpen,
    openSettings,
    closeSettings,
    canEditSettings,
    settingsForm,
    settingsFormResetKey,
    submitSettings,
    isSavingSettings,
    hasPendingSettingsResult,
    verifyRoomSettingsResult,
    settingsError,
    settingsResultNotice,
    dismissSettingsResultNotice,
    canKick,
    isKickHost,
    kickLockedReason,
    kickModalOpen,
    openKickModal,
    closeKickModal,
    kickTargets,
    kickPendingTarget,
    kickStatus,
    kickErrorCode,
    isKicking,
    canLookupKickResult,
    isAwaitingKickResolution,
    requestKickConfirm,
    lookupKickResult,
    canOpenFriendInvite,
    friendInviteModalOpen,
    openFriendInviteModal,
    closeFriendInviteModal,
    inviteFriends,
    invitingIds,
    inviteFriend,
    friendInviteError,
  } = pageState

  return (
    <div className="relative h-svh w-full overflow-hidden bg-black">
      <MatchingBackground visible={uiVisible} />
      <MatchingRoomPanelArea
        visible={uiVisible}
        slots={slots}
        waitingMessage={waitingMessage}
        roomTitle={roomTitle}
        partyCount={partyCount}
        partyMax={partyMax}
        roomCode={roomCode}
        roomCodeOpen={roomCodeOpen}
        onRoomCodeOpen={openRoomCode}
        onRoomCodeClose={closeRoomCode}
        roomCodeDisabled={!canViewRoomCode}
        isHost={isHost}
        isReady={isReady}
        isSettingReady={isSettingReady}
        onToggleReady={toggleReady}
        isStarting={isStarting}
        startLockedReason={startLockedReason}
        isRoomVerified={isRoomVerified}
        onStartGame={startGame}
        onDeleteRoom={deleteRoom}
        isDeleting={isDeleting}
        onLeaveRoom={handleBack}
        startBlockedMessage={startBlockedMessage}
        onDismissStartBlocked={dismissStartBlockedMessage}
      />
      <MatchingPartyHeader
        visible={uiVisible}
        partyCount={partyCount}
        transition={UI_REVEAL_TRANSITION}
      />
      <MatchingPageControls
        visible={uiVisible}
        onBack={handleBack}
        rightControls={
          matchingChat.chatAvailable || canOpenFriendInvite ? (
            <div className={MATCHING_RIGHT_ACTIONS_ROW_CLASS}>
              {matchingChat.chatAvailable ? (
                <MatchingChatToggleButton
                  open={matchingChat.closeupOpen}
                  onToggle={matchingChat.toggleCloseup}
                />
              ) : null}
              {canOpenFriendInvite ? (
                <FriendListToggleButton
                  open={friendInviteModalOpen}
                  ariaLabel="친구 초대"
                  className={MATCHING_RIGHT_ACTION_BTN_CLASS}
                  imgClassName={MATCHING_RIGHT_ACTION_BTN_IMG_CLASS}
                  onOpen={() => {
                    if (friendInviteModalOpen) closeFriendInviteModal()
                    else openFriendInviteModal()
                  }}
                />
              ) : null}
            </div>
          ) : null
        }
      />

      <MatchingRoomPlayerSessionProvider>
        <InGameChatCloseupOverlay {...matchingChat.closeupProps} />
      </MatchingRoomPlayerSessionProvider>
      <ReportDialog dialog={matchingChat.report} />

      <FriendInviteModalShell
        open={friendInviteModalOpen}
        onClose={closeFriendInviteModal}
      >
        <FriendInviteModalContent
          friends={inviteFriends}
          invitingIds={invitingIds}
          onInviteFriend={inviteFriend}
          errorMessage={friendInviteError}
        />
      </FriendInviteModalShell>

      {/* 다른 창이 떠 있을 땐 방장 버튼 숨김 */}
      {!settingsOpen && !kickModalOpen && !friendInviteModalOpen && !matchingChat.closeupOpen ? (
        <MatchingHostActionButtons
          visible={uiVisible}
          canEditSettings={canEditSettings}
          isKickHost={isKickHost}
          canKick={canKick}
          kickLockedReason={kickLockedReason}
          onOpenSettings={openSettings}
          onOpenKickModal={openKickModal}
        />
      ) : null}

      <SettingKickPlayerModalShell open={kickModalOpen} onClose={closeKickModal}>
        <SettingKickPlayerModalContent
          targets={kickTargets}
          pendingTarget={kickPendingTarget}
          status={kickStatus}
          errorCode={kickErrorCode}
          isSending={isKicking}
          canLookupResult={canLookupKickResult}
          isAwaitingResolution={isAwaitingKickResolution}
          onRequestConfirm={requestKickConfirm}
          onLookupResult={lookupKickResult}
        />
      </SettingKickPlayerModalShell>

      {hasPendingSettingsResult ? (
        <SettingsPendingNotice
          message={settingsError?.message}
          onVerify={verifyRoomSettingsResult}
        />
      ) : null}

      {/* 결과 안내는 편집 중에만 가림 (결과 확인 대기 안내와 따로 뜸) */}
      <RoomSettingsResultNotice
        message={settingsOpen ? null : settingsResultNotice}
        onDismiss={dismissSettingsResultNotice}
      />

      {settingsOpen ? (
        <SettingsEditOverlay
          settingsForm={settingsForm}
          formResetKey={settingsFormResetKey}
          isSaving={isSavingSettings}
          onSubmit={submitSettings}
          onCancel={closeSettings}
          settingsError={settingsError}
          hasPendingSettingsResult={hasPendingSettingsResult}
        />
      ) : null}
    </div>
  )
}
