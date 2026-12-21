import { createServerFn } from '@tanstack/react-start'
import { sql } from 'drizzle-orm'
import { getDb } from '@/db'
import { type EditorialGuide, getEditorialGuide } from '@/lib/editorial-guides'
import { isAllDayFree } from '@/lib/parking-fee'
import type { Destination, DestinationLot } from '@/types/parking'
import {
  type DestinationLotRow,
  type DestinationRow,
  rowToDestination,
  rowToDestinationLot,
} from './transforms'

export interface GuideReviewSnippet {
  id: number
  parkingLotId: string
  lotName: string
  overallScore: number
  comment: string
  createdAt: string
}

export interface EditorialGuideData {
  guide: EditorialGuide
  dest: Destination
  lots: DestinationLot[]
  reviews: GuideReviewSnippet[]
}

interface GuideReviewRow {
  id: number
  parking_lot_id: string
  lot_name: string
  overall_score: number
  comment: string
  created_at: string
}

const GUIDE_SLUG = /^[a-z0-9-]{2,64}$/

export const fetchEditorialGuideData = createServerFn({ method: 'GET' })
  .inputValidator((input: { slug: string }): { slug: string } => {
    if (!GUIDE_SLUG.test(input.slug)) throw new Error('invalid guide slug')
    return input
  })
  .handler(async ({ data }): Promise<EditorialGuideData | null> => {
    const guide = getEditorialGuide(data.slug)
    if (!guide) return null

    const db = getDb()
    const targetLotIds = [
      ...new Set([...guide.picks.map((pick) => pick.lotId), ...guide.comparisonLotIds]),
    ]

    const [destRows, lotRows, reviewRows] = await Promise.all([
      db.all(
        sql`SELECT id, name, slug, category, lat, lng, address, lot_count, free_count, published_at, source
            FROM destinations WHERE id = ${guide.destinationId} LIMIT 1`,
      ),
      db.all(
        sql`SELECT p.*,
              s.final_score AS avg_score,
              COALESCE(s.review_count, 0) AS review_count,
              s.reliability,
              dl.distance_m, dl.walk_minutes, dl.rank, dl.evidence
            FROM destination_lots dl
            JOIN parking_lots p ON p.id = dl.parking_lot_id
            LEFT JOIN parking_lot_stats s ON s.parking_lot_id = p.id
            WHERE dl.destination_id = ${guide.destinationId}
            ORDER BY dl.rank ASC`,
      ),
      targetLotIds.length > 0
        ? db.all(
            sql`SELECT r.id, r.parking_lot_id, p.name AS lot_name, r.overall_score, r.comment, r.created_at
                FROM user_reviews r
                JOIN parking_lots p ON p.id = r.parking_lot_id
                WHERE r.parking_lot_id IN (${sql.join(
                  targetLotIds.map((id) => sql`${id}`),
                  sql`, `,
                )})
                  AND r.is_seed = 0
                  AND LENGTH(TRIM(COALESCE(r.comment, ''))) >= 10
                ORDER BY r.created_at DESC
                LIMIT 6`,
          )
        : Promise.resolve([]),
    ])

    const destRow = (destRows as unknown as DestinationRow[])[0]
    if (!destRow) return null

    const dest = rowToDestination(destRow)
    const lots = (lotRows as unknown as DestinationLotRow[]).map(rowToDestinationLot)
    const reviews: GuideReviewSnippet[] = (reviewRows as unknown as GuideReviewRow[]).map((r) => ({
      id: r.id,
      parkingLotId: r.parking_lot_id,
      lotName: r.lot_name,
      overallScore: Number(r.overall_score),
      comment: r.comment.trim(),
      createdAt: r.created_at,
    }))

    return {
      guide,
      dest: {
        ...dest,
        lotCount: lots.length,
        freeCount: lots.filter(({ lot }) => isAllDayFree(lot.pricing)).length,
      },
      lots,
      reviews,
    }
  })
