// 채팅 기록 화면 파일, 채팅 찾기(방 코드·판 번호·회원 UUID·한국 날짜·채널·낱말) 목록 + 더 보기 + 한 줄 지우기 · 한 방 지우기
// 메뉴 표(adminRoutes) '/chat-logs/*'가 붙임, 찾기 칸은 주소(?gameId=)에도 남김, 채팅 글은 글자로만 보여 줌 (지난 판 화면 모양 그대로), 지울 때 사유 꼭
import { useCallback, useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import PageHeader from '@/admin/shared/ui/PageHeader'
import StatusNote from '@/admin/shared/ui/StatusNote'
import Field from '@/admin/shared/ui/Field'
import DataList from '@/admin/shared/ui/DataList'
import ConfirmDialog from '@/admin/shared/ui/ConfirmDialog'
import { formatKst } from '@/admin/shared/utils/time'
import { deleteChatLog, deleteRoomChatLogs, fetchChatLogs } from '@/admin/domains/chatLogs/api/chatLogs.api'
import { CHANNEL_OPTIONS, channelText, queryError } from '@/admin/domains/chatLogs/labels'

// 방 번호(roomId)는 찾기 칸에 없고 줄의 방 이름을 누르면 주소에만 들어감 (다시 찾아도 그 방 안에서, '전체 보기'로 풂)
const FILTER_KEYS = ['roomCode', 'gameId', 'userUuid', 'from', 'to', 'channel', 'q']
const ROW_BUTTON = 'min-h-11 rounded border border-line px-3 disabled:opacity-50'
const REASON_MAX = 200

// 주소 칸 → 찾기 값 (예: '?gameId=g1' → { roomCode:'', gameId:'g1', … , roomId:'' })
const filtersOf = (params) => Object.fromEntries([...FILTER_KEYS, 'roomId'].map((key) => [key, params.get(key) ?? '']))

// 방·판 칸: 방 코드(누르면 그 방 기록) + 판이면 몇 일째·판 결과 링크
function WhereCell({ row }) {
  return (
    <span className="flex flex-wrap gap-x-2">
      {row.roomId ? <Link className="text-accent underline" to={`/chat-logs?roomId=${encodeURIComponent(row.roomId)}`}>{row.roomCode ?? '방'}</Link> : '—'}
      {row.gameId ? <Link className="text-accent underline" to={`/games/${encodeURIComponent(row.gameId)}`}>{Number.isInteger(row.dayIndex) ? `판 ${row.dayIndex}일째` : '판'}</Link> : null}
    </span>
  )
}

const columnsOf = ({ setRemoving }) => [
  { key: 'sentAt', label: '보낸 시각', render: (row) => formatKst(row.sentAt) },
  { key: 'channel', label: '채널', render: (row) => channelText(row.channel) },
  { key: 'where', label: '방·판', render: (row) => <WhereCell row={row} /> },
  {
    key: 'sender', label: '보낸 사람', render: (row) => (
      <Link className="text-accent underline" to={`/chat-logs?userUuid=${encodeURIComponent(row.sender.uuid)}`}>{row.sender.nickname ?? '이름 없음'}</Link>
    ),
  },
  { key: 'text', label: '말', render: (row) => <span className="break-words">{row.text}</span> },
  {
    key: 'actions', label: '지우기', render: (row) => (
      <button type="button" onClick={() => setRemoving(row)} aria-label={`${row.sender.nickname ?? '이름 없음'} 말 지우기`} className={ROW_BUTTON}>지우기</button>
    ),
  },
]

// 사유를 꼭 받는 지우기 확인 창 (회원 제재 칸 ReasonDialog와 같은 모양: 사유 비면 버튼 꺼짐, 사유 줄 다시 보여 줌)
// 사유 칸 상태는 창 안에 둠 → 칠 때 바깥 화면은 다시 안 그림
function DeleteDialog({ title, lines, confirmLabel, onSubmit, onCancel }) {
  const [reason, setReason] = useState('')
  const trimmed = reason.trim()
  return (
    <ConfirmDialog
      title={title}
      lines={[...lines, `사유: ${trimmed || '아직 비어 있어요'}`]}
      danger
      confirmLabel={confirmLabel}
      confirmDisabled={!trimmed}
      onConfirm={() => onSubmit(trimmed)}
      onCancel={onCancel}
    >
      <Field label="지우는 사유 (관리자 기록에만 남아요)" as="textarea" rows={3} maxLength={REASON_MAX} value={reason} onChange={(event) => setReason(event.target.value)} />
    </ConfirmDialog>
  )
}

function SearchForm({ initial, onSearch }) {
  const [draft, setDraft] = useState(initial)
  const [error, setError] = useState(null)
  const set = (key) => (event) => setDraft({ ...draft, [key]: key === 'q' ? event.target.value : event.target.value.trim() })
  const submit = (event) => {
    event.preventDefault()
    const picked = { ...draft, q: draft.q.trim() }
    const message = queryError(picked)
    setError(message)
    if (!message) onSearch(picked)
  }
  return (
    <form onSubmit={submit} className="mb-4 grid grid-cols-1 items-end gap-3 sm:grid-cols-4">
      <Field label="방 코드" value={draft.roomCode} onChange={set('roomCode')} placeholder="예: ABC234" autoComplete="off" />
      <Field label="판 번호" value={draft.gameId} onChange={set('gameId')} placeholder="지난 판 화면의 판 번호" autoComplete="off" />
      <Field label="회원 UUID" value={draft.userUuid} onChange={set('userUuid')} placeholder="보낸 사람" autoComplete="off" />
      <Field label="채널" as="select" value={draft.channel} onChange={set('channel')}>
        {CHANNEL_OPTIONS.map(([value, label]) => <option key={value || 'all'} value={value}>{label}</option>)}
      </Field>
      <Field label="시작 날짜" type="date" value={draft.from} onChange={set('from')} />
      <Field label="끝 날짜" type="date" value={draft.to} onChange={set('to')} />
      <Field label="낱말" value={draft.q} onChange={set('q')} maxLength={50} error={error} autoComplete="off" />
      <button type="submit" className="min-h-11 rounded bg-accent px-4 font-semibold text-accent-ink">찾기</button>
    </form>
  )
}

// 목록 불러오기: 주소 칸(filterKey)이 바뀌면 처음부터, load(filters, before)는 다시·더 보기
function useChatLogList(filterKey) {
  const [items, setItems] = useState(null)
  const [nextBefore, setNextBefore] = useState(null)
  const [gameEnded, setGameEnded] = useState(null)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)

  // before 있으면 뒤에 이어 붙임
  const load = useCallback(async (picked, before) => {
    setBusy(true)
    setError(null)
    try {
      const page = await fetchChatLogs({ ...picked, before })
      setItems((shown) => (before ? [...(shown ?? []), ...page.items] : page.items))
      setNextBefore(page.nextBefore)
      setGameEnded(page.gameEnded ?? null)
    } catch (caught) {
      setError(caught)
    } finally {
      setBusy(false)
    }
  }, [])

  // 주소 칸이 바뀔 때마다 처음부터 (상태는 답 온 뒤에만 바꿈)
  useEffect(() => {
    fetchChatLogs(filtersOf(new URLSearchParams(filterKey))).then((page) => {
      setError(null)
      setItems(page.items)
      setNextBefore(page.nextBefore)
      setGameEnded(page.gameEnded ?? null)
    }, setError)
  }, [filterKey])

  return { items, setItems, nextBefore, gameEnded, error, busy, load }
}

export default function ChatLogsPage() {
  const [params, setParams] = useSearchParams()
  const filters = filtersOf(params)
  const filterKey = params.toString()
  const { items, setItems, nextBefore, gameEnded, error, busy, load } = useChatLogList(filterKey)
  const [removing, setRemoving] = useState(null)
  const [removingRoom, setRemovingRoom] = useState(false)
  const [notice, setNotice] = useState(null)

  const search = (draft) => {
    setNotice(null)
    setParams(Object.fromEntries(Object.entries(draft).filter(([, value]) => value)))
  }

  const closeDialogs = () => {
    setRemoving(null)
    setRemovingRoom(false)
  }

  // 확인 창에서 누름 → 지움 (실패는 확인 창이 보여 줌)
  const removeLine = async (reason) => {
    await deleteChatLog(removing.id, reason)
    setItems((shown) => (shown ?? []).filter((row) => row.id !== removing.id))
    setNotice(`${removing.sender.nickname ?? '이름 없음'}의 말 한 줄을 지웠어요.`)
    closeDialogs()
  }
  const removeRoom = async (reason) => {
    const { deleted } = await deleteRoomChatLogs(filters.roomId, reason)
    setNotice(`이 방 채팅 기록 ${deleted}줄을 지웠어요.`)
    closeDialogs()
    void load(filters)
  }

  const roomShown = items?.find((row) => row.roomId === filters.roomId)?.roomCode ?? filters.roomId

  return (
    <section className="min-w-0">
      <PageHeader
        title="채팅 기록"
        description="대기방·판 채팅을 30일 동안 보관해요. 기간은 최대 31일, 진행 중인 판 채팅은 판이 끝난 뒤에 보여요. 볼 때마다 처리 이력에 남아요"
        actions={filters.roomId ? (
          <button type="button" onClick={() => setRemovingRoom(true)} className={ROW_BUTTON}>이 방 기록 모두 지우기</button>
        ) : null}
      />
      <SearchForm key={filterKey} initial={filters} onSearch={search} />
      {filters.roomId ? (
        <p className="mb-4 text-sm text-muted">방 {roomShown}의 기록만 보고 있어요. <Link className="text-accent underline" to="/chat-logs">전체 보기</Link></p>
      ) : null}
      {notice ? <p role="status" className="mb-4 text-sm">{notice}</p> : null}
      {gameEnded === false ? <p role="status" className="mb-4 text-sm text-muted">진행 중인 판이라 채팅을 아직 볼 수 없어요. 판이 끝나면 보여요.</p> : null}
      {error ? <StatusNote state="error" error={error} onRetry={() => load(filters)} /> : null}
      {!items && !error ? <StatusNote state="loading" /> : null}
      {items ? <DataList columns={columnsOf({ setRemoving })} rows={items} caption="채팅 기록 목록" empty="찾은 채팅이 없어요. 조건을 바꿔 보세요." /> : null}
      {nextBefore ? (
        <button type="button" disabled={busy} onClick={() => load(filters, nextBefore)} className="mt-3 min-h-11 rounded border border-line px-4 disabled:opacity-50">
          {busy ? '불러오는 중…' : '더 보기'}
        </button>
      ) : null}
      {removing ? (
        <DeleteDialog
          title="이 말을 지울까요?"
          lines={[`보낸 사람: ${removing.sender.nickname ?? '이름 없음'}`, `보낸 시각: ${formatKst(removing.sentAt)}`, '지우면 되돌릴 수 없어요. 지운 일은 처리 이력에 남아요.']}
          confirmLabel="지우기"
          onSubmit={removeLine}
          onCancel={closeDialogs}
        />
      ) : null}
      {removingRoom ? (
        <DeleteDialog
          title="이 방 채팅 기록을 모두 지울까요?"
          lines={[`방: ${roomShown}`, '대기방 채팅과 이 방에서 끝난 판 채팅이 모두 지워져요. 되돌릴 수 없어요.']}
          confirmLabel="모두 지우기"
          onSubmit={removeRoom}
          onCancel={closeDialogs}
        />
      ) : null}
    </section>
  )
}
