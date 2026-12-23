import { sql } from 'drizzle-orm'
import { getDb } from '@/db'
import {
  applyFieldEdit,
  DEFAULT_FIELD_SOURCES,
  type FieldSources,
  isFieldGroup,
  parseFieldPayload,
} from '@/lib/lot-field-groups'
import { statusToFieldSource } from '@/lib/lot-field-transitions'
import type { ParkingLot } from '@/types/parking'

export interface ActiveEditRow {
  id: number
  field_group: string
  payload: string
  status: string
}

/**
 * 한 주차장의 활성 제보(applied·verified)를 읽는다. 원본 조회와 나란히 부를 수 있게 얹기와 나눴다.
 *
 * 테이블이 아직 없는 환경(마이그레이션 전 로컬)에서도 상세페이지가 죽으면 안 된다 —
 * `fetchDestinationsForLot` 과 같은 이유로 실패를 삼키고 빈 목록을 돌려준다.
 */
export async function loadActiveFieldEdits(lotId: string): Promise<ActiveEditRow[]> {
  try {
    return (await getDb().all(
      sql`SELECT id, field_group, payload, status
          FROM lot_field_edits
          WHERE parking_lot_id = ${lotId}
            AND status IN ('applied', 'verified')`,
    )) as unknown as ActiveEditRow[]
  } catch {
    return []
  }
}

/** 활성 제보를 원본 위에 얹는다 */
export function mergeFieldEdits(
  lot: ParkingLot,
  rows: ActiveEditRow[],
): { lot: ParkingLot; fieldSources: FieldSources } {
  const fieldSources: FieldSources = { ...DEFAULT_FIELD_SOURCES }
  let merged = lot

  for (const row of rows) {
    if (!isFieldGroup(row.field_group)) continue
    const payload = parseFieldPayload(row.field_group, row.payload)
    if (!payload) continue
    merged = applyFieldEdit(merged, row.field_group, payload)
    fieldSources[row.field_group] = statusToFieldSource(
      row.status === 'verified' ? 'verified' : 'applied',
    )
  }

  return { lot: merged, fieldSources }
}
