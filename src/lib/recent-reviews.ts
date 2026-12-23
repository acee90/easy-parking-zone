import { getRegionForAddress } from '@/lib/parking-regions'
import { makeParkingSlug } from '@/lib/slug'

export interface RecentReviewRow {
  id: number
  parking_lot_id: string
  overall_score: number
  comment: string | null
  created_at: string
  name: string
  address: string | null
}

export interface RecentReview {
  id: number
  slug: string
  lotName: string
  /** "서울 송파구". 주소에서 알 수 없으면 빈 글자 */
  area: string
  score: number
  comment: string | null
  /** YYYY-MM-DD, 한국 시간 */
  date: string
}

/** 시·도 이름은 짧은 표기로 맞추고 바로 아래 시·군·구까지만 남긴다 */
export function shortArea(address: string | null): string {
  const region = getRegionForAddress(address)
  if (!region || !address) return ''
  const district = address.trim().split(/\s+/)[1] ?? ''
  return /[시군구]$/.test(district) ? `${region.label} ${district}` : region.label
}

/** 최신순 행에서 주차장마다 가장 새 후기 하나만 남긴다 */
export function toRecentReviews(rows: RecentReviewRow[], limit: number): RecentReview[] {
  const seen = new Set<string>()
  return rows
    .filter((row) => !seen.has(row.parking_lot_id) && seen.add(row.parking_lot_id))
    .slice(0, limit)
    .map((row) => ({
      id: row.id,
      slug: makeParkingSlug(row.name, row.parking_lot_id),
      lotName: row.name,
      area: shortArea(row.address),
      score: row.overall_score,
      comment: row.comment?.trim().replace(/\s+/g, ' ') || null,
      date: new Date(Date.parse(`${row.created_at.replace(' ', 'T')}Z`) + 9 * 3600_000)
        .toISOString()
        .slice(0, 10),
    }))
}
