import { getRegionForAddress } from '@/lib/parking-regions'
import { PARKING_VISIT_CHECKS } from '@/lib/parking-visit-checks'
import { parkingPath } from '@/lib/slug'
import { VERIFIED_PARKING_GUIDES } from '@/lib/verified-parking-guides'

/** 사이트맵에 올린 주차장 상세. 홈 말고도 지역 허브와 목적지 페이지에서 이어 준다. */
export interface CuratedLotLink {
  id: string
  name: string
  path: string
  /** 링크 옆에 붙이는 한 줄. 공식 안내는 요약, 후기 확인은 주제 */
  note: string
  region: string
}

const CURATED = [
  ...VERIFIED_PARKING_GUIDES.map(({ id, name, summary }) => ({ id, name, note: summary })),
  ...PARKING_VISIT_CHECKS.map(({ id, name, topic }) => ({ id, name, note: `후기: ${topic}` })),
]

export const CURATED_LOT_IDS = CURATED.map(({ id }) => id)

/** 주소로 지역을 붙인다. 주소가 없거나 지역을 못 찾은 곳은 뺀다(어느 허브에도 걸지 않는다). */
export function buildCuratedLotLinks(addressById: Record<string, string | null>): CuratedLotLink[] {
  return CURATED.flatMap(({ id, name, note }) => {
    const region = getRegionForAddress(addressById[id])?.label
    return region ? [{ id, name, note, region, path: parkingPath({ id, name }) }] : []
  })
}
