import { getDistrictForAddress, getRegionForAddress } from '@/lib/parking-regions'
import { sharedJson } from './cache-json'
import { SITEMAP_LOT_SQL } from './indexable-lot'

/** 색인을 허용해 사이트맵에 싣는 상세 한 곳. 지역과 시군구는 주소에서 계산한다 */
export interface IndexableLot {
  id: string
  name: string
  updated_at: string | null
  region: string | null
  district: string | null
}

type Row = { id: string; name: string; address: string | null; updated_at: string | null }

/** 시군구 페이지를 색인하고 사이트맵에 싣는 최소 주차장 수. 이보다 적으면 링크만 잇는다 */
export const MIN_DISTRICT_LOTS = 5

const QUERY = `SELECT p.id, p.name, p.address, substr(p.updated_at, 1, 10) AS updated_at
  FROM parking_lots p LEFT JOIN parking_lot_stats s ON s.parking_lot_id = p.id
  WHERE ${SITEMAP_LOT_SQL} ORDER BY p.id`

/** 사이트맵, 지역 허브, 시군구 페이지가 함께 쓰는 목록. 전체를 훑어서 하루 동안 공유한다. */
export function loadIndexableLots(query: (sql: string) => Promise<Row[]>): Promise<IndexableLot[]> {
  return sharedJson('indexable-lots-v1', 86400, async () =>
    (await query(QUERY)).map(({ id, name, address, updated_at }) => ({
      id,
      name: name.replaceAll('&amp;', '&'),
      updated_at,
      region: getRegionForAddress(address)?.label ?? null,
      district: getDistrictForAddress(address)?.district ?? null,
    })),
  )
}

/** 지역 안의 시군구별 주차장 수. 많은 순 */
export function countDistricts(
  lots: readonly IndexableLot[],
  region: string,
): { name: string; count: number }[] {
  const counts = new Map<string, number>()
  for (const lot of lots) {
    if (lot.region !== region || !lot.district) continue
    counts.set(lot.district, (counts.get(lot.district) ?? 0) + 1)
  }
  return [...counts]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'ko'))
}
