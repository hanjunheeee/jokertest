// 우리 배너 서버 부르기 파일, 배너 목록 · 올리기 · 켜고 끄기 · 지우기 (/admin-api/ad-banners)
// 배너 화면(AdBannersPage·AdBannerForm)이 씀, 미리보기 그림은 imageUrlOf 주소를 <img>로 바로 읽음
import { adminApi } from '@/admin/shared/api/adminClient'

// → { items:[{ id, title, imageType, imageBytes, linkUrl, startsAt, endsAt, isActive, isLive, createdAt }] }
export const fetchAdBanners = () => adminApi.get('/ad-banners')

// { title, imageBase64, linkUrl|null, startsAt|null, endsAt|null } → { banner }
export const createAdBanner = (banner) => adminApi.send('POST', '/ad-banners', banner)

export const setAdBannerActive = (id, isActive) => adminApi.send('PATCH', `/ad-banners/${id}`, { isActive })

export const deleteAdBanner = (id) => adminApi.send('DELETE', `/ad-banners/${id}`)

// 미리보기 그림 주소 (같은 출처라 관리자 화면 보안 설정 img-src 'self' 안)
export const imageUrlOf = (id) => `/admin-api/ad-banners/${id}/image`
