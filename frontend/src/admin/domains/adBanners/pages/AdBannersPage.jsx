// 우리 배너 화면 파일, 배너 목록(미리보기·누르면 갈 주소·기간·지금 보임) + 새 배너 + 켜고 끄기 + 지우기
// 메뉴 표(adminRoutes)가 /ad-banners에 붙임, 플레이어는 모바일 하단 광고 줄에서 구글 광고와 번갈아 봄
import { useCallback, useEffect, useState } from 'react'
import PageHeader from '@/admin/shared/ui/PageHeader'
import DataList from '@/admin/shared/ui/DataList'
import StatusNote from '@/admin/shared/ui/StatusNote'
import ConfirmDialog from '@/admin/shared/ui/ConfirmDialog'
import { formatKst } from '@/admin/shared/utils/time'
import { adminErrorText } from '@/admin/shared/api/errorText'
import AdBannerForm from '@/admin/domains/adBanners/components/AdBannerForm'
import { deleteAdBanner, fetchAdBanners, imageUrlOf, setAdBannerActive } from '@/admin/domains/adBanners/api/adBanners.api'

const ROW_BUTTON = 'min-h-11 rounded border border-line px-3 disabled:opacity-50'

// 기간 글자 (예: 둘 다 없음 → '언제나', 끝만 → '~ 2026-12-31 23:59')
const periodText = (row) => {
  if (!row.startsAt && !row.endsAt) return '언제나'
  return `${row.startsAt ? formatKst(row.startsAt) : ''} ~ ${row.endsAt ? formatKst(row.endsAt) : ''}`.trim()
}

// 상태 글자: 꺼짐 / 켜짐·지금 보임 / 켜짐·기간 밖 (켜 놨는데 안 보이는 까닭을 바로 알게)
const stateText = (row) => {
  if (!row.isActive) return '꺼짐'
  return row.isLive ? '켜짐 · 지금 보임' : '켜짐 · 기간 밖'
}

function useBannerList() {
  const [list, setList] = useState({ state: 'loading', items: [], error: null })

  const load = useCallback(async () => {
    try {
      const { items } = await fetchAdBanners()
      setList({ state: 'ready', items, error: null })
    } catch (error) {
      setList((old) => ({ ...old, state: 'error', error }))
    }
  }, [])

  useEffect(() => { void load() }, [load])
  return { list, load }
}

// 목록 칸: 미리보기·이름·누르면 갈 주소·기간·상태·바꾸기 버튼(켜고 끄기·지우기)
function bannerColumns({ toggle, busyId, setRemoving }) {
  return [
    {
      key: 'image', label: '미리보기', render: (row) => (
        <img src={imageUrlOf(row.id)} alt={`${row.title} 배너`} className="h-[50px] w-[160px] border border-line bg-black object-contain" />
      ),
    },
    { key: 'title', label: '이름' },
    {
      key: 'linkUrl', label: '누르면 갈 주소', render: (row) => (row.linkUrl
        ? <a href={row.linkUrl} target="_blank" rel="noopener noreferrer" className="break-all text-accent underline">{row.linkUrl}</a>
        : '없음'),
    },
    { key: 'period', label: '기간', render: periodText },
    { key: 'state', label: '상태', render: stateText },
    {
      key: 'actions', label: '바꾸기', render: (row) => (
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => toggle(row)} disabled={busyId === row.id} aria-label={`${row.title} ${row.isActive ? '끄기' : '켜기'}`}
            className={ROW_BUTTON}>{row.isActive ? '끄기' : '켜기'}</button>
          <button type="button" onClick={() => setRemoving(row)} disabled={busyId === row.id} aria-label={`${row.title} 지우기`} className={ROW_BUTTON}>지우기</button>
        </div>
      ),
    },
  ]
}

export default function AdBannersPage() {
  const { list, load } = useBannerList()
  const [creating, setCreating] = useState(false)
  const [removing, setRemoving] = useState(null)
  const [notice, setNotice] = useState(null)
  const [actionError, setActionError] = useState(null)
  const [busyId, setBusyId] = useState(null)

  const toggle = async (row) => {
    setBusyId(row.id)
    setActionError(null)
    try {
      const { banner } = await setAdBannerActive(row.id, !row.isActive)
      setNotice(`${banner.title} 배너를 ${banner.isActive ? '켰어요' : '껐어요'}.`)
      void load()
    } catch (error) {
      setActionError(error)
    } finally {
      setBusyId(null)
    }
  }

  // 확인 창에서 누름 → 지움 (실패는 확인 창이 보여 줌)
  const remove = async () => {
    await deleteAdBanner(removing.id)
    setNotice(`${removing.title} 배너를 지웠어요.`)
    setRemoving(null)
    void load()
  }

  const afterCreate = (banner) => {
    setCreating(false)
    setNotice(`${banner.title} 배너를 올렸어요.`)
    void load()
  }

  const columns = bannerColumns({ toggle, busyId, setRemoving })

  return (
    <section>
      <PageHeader title="배너 광고" description="올린 배너는 모바일 하단 광고 줄에서 구글 광고와 화면마다 번갈아 보여요. 켜짐 + 기간 안인 것만 보여요."
        actions={creating ? null : (
          <button type="button" onClick={() => setCreating(true)} className="min-h-11 rounded bg-accent px-4 font-semibold text-accent-ink">새 배너</button>
        )} />
      {creating ? <AdBannerForm onCreated={afterCreate} onCancel={() => setCreating(false)} /> : null}
      {notice ? <p role="status" className="mb-4 text-sm">{notice}</p> : null}
      {actionError ? <p role="alert" className="mb-4 text-sm text-danger">{adminErrorText(actionError)}</p> : null}
      {list.state === 'loading' ? <StatusNote state="loading" /> : null}
      {list.state === 'error' ? <StatusNote state="error" error={list.error} onRetry={() => load()} /> : null}
      {list.state === 'ready' ? (
        <DataList columns={columns} rows={list.items} caption="배너 목록" empty="아직 배너가 없어요. 새 배너를 올려 주세요." />
      ) : null}
      {removing ? (
        <ConfirmDialog
          title="배너를 지울까요?"
          lines={[`이름: ${removing.title}`, '지우면 되돌릴 수 없어요. 잠깐 내리려면 끄기를 써 주세요.']}
          danger
          confirmLabel="지우기"
          onConfirm={remove}
          onCancel={() => setRemoving(null)}
        />
      ) : null}
    </section>
  )
}
