// 우리 배너 올리기 폼 파일, 이름·그림 파일·누르면 갈 주소·기간 → 올리기 (서버가 규칙 어긴 칸을 알려 주면 그 칸 옆에 표시)
// 배너 화면(AdBannersPage)이 씀, 그림은 base64 글자로 보냄 (종류·크기는 서버가 파일 머리로 다시 봄), 기간은 한국 시각으로 받고 UTC로 보냄
import { useState } from 'react'
import Field from '@/admin/shared/ui/Field'
import { adminErrorText } from '@/admin/shared/api/errorText'
import { createAdBanner } from '@/admin/domains/adBanners/api/adBanners.api'

const BUTTON = 'min-h-11 rounded px-4 font-semibold disabled:cursor-not-allowed disabled:opacity-50'
// 서버 상한과 같음 (admin/services/adBanners/manage.js) — 큰 파일은 보내기 전에 바로 알려 줌
const MAX_IMAGE_BYTES = 64 * 1024
const ACCEPT = 'image/png,image/jpeg,image/webp,image/gif'
const EMPTY = Object.freeze({ title: '', linkUrl: '', startsAt: '', endsAt: '' })
const FIELD_TEXT = Object.freeze({
  title: '1~40자로 적어 주세요.',
  image: 'png·jpg·webp·gif 그림, 64KB 이하만 올릴 수 있어요.',
  linkUrl: 'https://로 시작하는 주소만 넣을 수 있어요.',
  startsAt: '날짜·시각을 다시 골라 주세요.',
  endsAt: '끝 시각은 시작 시각 뒤로 골라 주세요.',
})

// 날짜·시각 칸(한국 시각, 'YYYY-MM-DDTHH:mm') → UTC ISO, 비면 null (예: '2026-12-20T09:00' → '2026-12-20T00:00:00.000Z')
const kstToIso = (text) => {
  if (!text) return null
  const date = new Date(`${text}:00+09:00`)
  return Number.isNaN(date.getTime()) ? text : date.toISOString()
}

// 파일 → { base64, preview } (preview = 미리보기용 data: 주소, base64 = 그 뒤 글자)
const readImageFile = (file) => new Promise((resolve, reject) => {
  const reader = new FileReader()
  reader.onload = () => {
    const preview = String(reader.result)
    resolve({ base64: preview.slice(preview.indexOf(',') + 1), preview })
  }
  reader.onerror = () => reject(reader.error)
  reader.readAsDataURL(file)
})

// 고른 그림 미리보기 (모바일 하단 줄과 같은 320×50 칸)
function ImagePreview({ preview }) {
  return (
    <div className="flex flex-col gap-1">
      <p className="text-sm font-semibold">미리보기 (휴대폰 하단 줄 크기)</p>
      <img src={preview} alt="고른 배너 미리보기" className="h-[50px] w-[320px] max-w-full border border-line bg-black object-contain" />
    </div>
  )
}

export default function AdBannerForm({ onCreated, onCancel }) {
  const [form, setForm] = useState({ ...EMPTY })
  const [image, setImage] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  const change = (key) => (event) => {
    const { value } = event.target
    setForm((old) => ({ ...old, [key]: value }))
  }
  const serverField = error?.code === 'INVALID_AD_BANNER' ? error.details?.field : null
  const fieldError = (key) => (serverField === key ? FIELD_TEXT[key] ?? '값을 다시 확인해 주세요.' : null)

  // 그림 고름 → 크기 먼저 보고 읽음 (64KB 넘으면 안 읽고 칸 옆에 알림)
  const pickImage = async (event) => {
    const file = event.target.files?.[0]
    setImage(null)
    setError(null)
    if (!file) return
    if (file.size > MAX_IMAGE_BYTES) {
      setError({ code: 'INVALID_AD_BANNER', details: { field: 'image' } })
      return
    }
    setImage(await readImageFile(file))
  }

  const submit = async (event) => {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const { banner } = await createAdBanner({
        title: form.title.trim(),
        imageBase64: image.base64,
        linkUrl: form.linkUrl.trim() || null,
        startsAt: kstToIso(form.startsAt),
        endsAt: kstToIso(form.endsAt),
      })
      onCreated(banner)
    } catch (caught) {
      setError(caught)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} aria-label="새 배너" className="mb-6 flex flex-col gap-3 rounded border border-line bg-panel p-4">
      <h2 className="text-lg font-bold">새 배너</h2>
      <Field label="이름" name="title" value={form.title} onChange={change('title')} error={fieldError('title')} hint="관리자용 이름이자 그림 설명 (예: 겨울 행사)" maxLength={40} />
      <Field label="그림 파일" name="image" type="file" accept={ACCEPT} onChange={pickImage} error={fieldError('image')} hint="320×50 또는 640×100 그림 권장, 64KB 이하 png·jpg·webp·gif" />
      {image ? <ImagePreview preview={image.preview} /> : null}
      <Field label="누르면 갈 주소" name="linkUrl" type="url" inputMode="url" value={form.linkUrl} onChange={change('linkUrl')} error={fieldError('linkUrl')} hint="https:// 주소만, 비우면 눌러도 아무 일 없음 (새 창으로 열림)" maxLength={500} />
      <div className="flex flex-wrap gap-3">
        <Field label="시작 시각(한국)" name="startsAt" type="datetime-local" value={form.startsAt} onChange={change('startsAt')} error={fieldError('startsAt')} hint="비우면 바로" />
        <Field label="끝 시각(한국)" name="endsAt" type="datetime-local" value={form.endsAt} onChange={change('endsAt')} error={fieldError('endsAt')} hint="비우면 끝 없음" />
      </div>
      {error && !serverField ? <p role="alert" className="text-sm text-danger">{adminErrorText(error)}</p> : null}
      {serverField ? <p role="alert" className="text-sm text-danger">표시된 칸을 고쳐 주세요.</p> : null}
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={busy || !form.title.trim() || !image} className={`${BUTTON} bg-accent text-accent-ink`}>
          {busy ? '올리는 중…' : '올리기'}
        </button>
        <button type="button" onClick={onCancel} disabled={busy} className={`${BUTTON} border border-line`}>취소</button>
      </div>
    </form>
  )
}
