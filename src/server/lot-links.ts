import { sql } from 'drizzle-orm'
import type { LotLink } from '@/components/wiki/LotLinkList'
import { getDb } from '@/db'
import { isConfirmedFree, isUnconfirmedFree } from '@/lib/free-parking'
import { hourlyFee } from '@/lib/near/hourly-fee'
import { addressWithinArea } from '@/lib/parking-regions'
import { type ParkingLotRow, rowToParkingLot } from './transforms'

/** id로 주차장을 읽는다. 기본키 조회라 읽는 행은 id 수만큼이다. */
export async function fetchLotRows(ids: readonly string[]): Promise<ParkingLotRow[]> {
  if (ids.length === 0) return []
  return getDb().all<ParkingLotRow>(sql`
    SELECT p.*, s.final_score AS avg_score, COALESCE(s.review_count, 0) AS review_count,
      s.reliability
    FROM json_each(${JSON.stringify(ids)}) AS wanted
    JOIN parking_lots p ON p.id = wanted.value
    LEFT JOIN parking_lot_stats s ON s.parking_lot_id = p.id
    ORDER BY p.total_spaces DESC, p.id`)
}

export function toLotLinks(rows: readonly ParkingLotRow[]): LotLink[] {
  return rows.map((row) => {
    const lot = rowToParkingLot(row)
    const { fee, text, detail } = hourlyFee(lot)
    return {
      id: lot.id,
      name: lot.name,
      facts: [
        addressWithinArea(lot.address),
        lot.type,
        lot.totalSpaces > 0 && `${lot.totalSpaces.toLocaleString()}면`,
        // 1시간 요금이 있으면 산식은 상세페이지에서 본다. 값이 없을 때만 이유를 적는다
        fee === null && detail,
      ]
        .filter(Boolean)
        .join(' · '),
      fee,
      feeText: text,
      free: isConfirmedFree(lot),
      unconfirmedFree: isUnconfirmedFree(lot),
    }
  })
}
