import { sql } from 'drizzle-orm'
import { getDb } from '@/db'
import type { DestinationLot } from '@/types/parking'
import { cachedJson } from './cache-json'
import { type DestinationLotRow, rowToDestinationLot } from './transforms'

/**
 * 목적지 주변 주차장 전체(rank 순). 한 곳에 200행이 넘기도 해 한 시간 캐시한다.
 * 목록은 scripts/near/recompute-destination-lots.ts 가 미리 계산한다.
 */
export function loadDestinationLots(destinationId: string): Promise<DestinationLot[]> {
  return cachedJson(`destination-lots-v1/${destinationId}`, 3600, async () => {
    const rows = await getDb().all(
      sql`SELECT p.*,
            s.final_score AS avg_score,
            COALESCE(s.review_count, 0) AS review_count,
            s.reliability,
            dl.distance_m, dl.walk_minutes, dl.rank, dl.evidence
          FROM destination_lots dl
          JOIN parking_lots p ON p.id = dl.parking_lot_id
          LEFT JOIN parking_lot_stats s ON s.parking_lot_id = p.id
          WHERE dl.destination_id = ${destinationId}
          ORDER BY dl.rank ASC`,
    )
    return (rows as unknown as DestinationLotRow[]).map(rowToDestinationLot)
  })
}
