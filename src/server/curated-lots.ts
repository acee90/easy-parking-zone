import { sql } from 'drizzle-orm'
import { getDb } from '@/db'
import { buildCuratedLotLinks, CURATED_LOT_IDS, type CuratedLotLink } from '@/lib/curated-lots'
import { cachedJson } from './cache-json'

/** 사이트맵 주차장 상세의 지역. 21행 조회라 가볍고, 목록이 바뀌면 키 버전을 올린다. */
export function loadCuratedLotLinks(): Promise<CuratedLotLink[]> {
  return cachedJson('curated-lot-links-v1', 3600, async () => {
    const rows = (await getDb().all(
      sql`SELECT id, address FROM parking_lots WHERE id IN (${sql.join(
        CURATED_LOT_IDS.map((id) => sql`${id}`),
        sql`, `,
      )})`,
    )) as Array<{ id: string; address: string | null }>
    return buildCuratedLotLinks(Object.fromEntries(rows.map((r) => [r.id, r.address])))
  })
}
