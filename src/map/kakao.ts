import type { Place } from '../model/types'

declare global {
  interface Window { kakao: any }
}

let loading: Promise<any> | null = null

/** 카카오 지도 SDK(services 포함)를 한 번만 불러온다. 오프라인이면 reject. */
export function loadKakao(): Promise<any> {
  if (loading) return loading
  loading = new Promise((resolve, reject) => {
    const key = import.meta.env.VITE_KAKAO_JS_KEY
    if (!key) return reject(new Error('VITE_KAKAO_JS_KEY가 설정되지 않았습니다'))
    if (!navigator.onLine) return reject(new Error('offline'))
    const s = document.createElement('script')
    s.src = `https://dapi.kakao.com/v2/maps/sdk.js?appkey=${key}&libraries=services&autoload=false`
    s.onload = () => window.kakao.maps.load(() => resolve(window.kakao))
    s.onerror = () => reject(new Error('카카오 지도를 불러오지 못했습니다'))
    document.head.appendChild(s)
  }).catch(e => {
    loading = null
    throw e
  })
  return loading
}

/** '대전'처럼 시·도·군·구 하나를 가리키는 이름이면 그 지역. 음식 이름과 겹치는 동네(우동 등)는 뺀다. */
export function regionPlace(query: string, found: any[]): Place | undefined {
  const [d] = found
  if (found.length !== 1 || d.address_type !== 'REGION' || /[읍면동리가]$/.test(d.address_name)) return undefined
  return { name: query, address: d.address_name, lat: Number(d.y), lng: Number(d.x) }
}

export async function searchPlaces(query: string): Promise<Place[]> {
  const kakao = await loadKakao()
  // 장소 검색은 지역 이름에 그 지역 관광지를 내놓으므로, 지역은 주소 검색으로 찾아 맨 앞에 둔다
  const region = new Promise<Place | undefined>(resolve => {
    new kakao.maps.services.Geocoder().addressSearch(query, (data: any[], status: string) =>
      resolve(status === kakao.maps.services.Status.OK ? regionPlace(query, data) : undefined))
  })
  const places = new Promise<Place[]>((resolve, reject) => {
    new kakao.maps.services.Places().keywordSearch(query, (data: any[], status: string) => {
      if (status === kakao.maps.services.Status.OK) {
        resolve(
          data.slice(0, 10).map(d => ({
            name: d.place_name,
            address: d.road_address_name || d.address_name,
            lat: Number(d.y),
            lng: Number(d.x),
          })),
        )
      } else if (status === kakao.maps.services.Status.ZERO_RESULT) resolve([])
      else reject(new Error('장소 검색 실패'))
    })
  })
  const [r, list] = await Promise.all([region, places])
  return r ? [r, ...list] : list
}
