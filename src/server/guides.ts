import { createServerFn } from '@tanstack/react-start'
import { sql } from 'drizzle-orm'
import { getDb } from '@/db'
import { EDITORIAL_GUIDES, type EditorialGuide, getEditorialGuide } from '@/lib/editorial-guides'
import { isConfirmedFree } from '@/lib/free-parking'
import { hideUnreliable, toMapDots } from '@/lib/guide-fees'
import type { Destination, DestinationLot } from '@/types/parking'
import { cachedJson } from './cache-json'
import { loadDestinationLots } from './destination-lots'
import { type DestinationRow, rowToDestination } from './transforms'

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
  /** 가이드에서 다루는 주차장만. 나머지는 수만 dest.lotCount 로 보낸다 */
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

    const [destRows, lots, reviewRows] = await Promise.all([
      db.all(
        sql`SELECT id, name, slug, category, lat, lng, address, lot_count, free_count, published_at, source
            FROM destinations WHERE id = ${guide.destinationId} LIMIT 1`,
      ),
      loadDestinationLots(guide.destinationId),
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
        freeCount: lots.filter(({ lot }) => isConfirmedFree(lot)).length,
      },
      lots: lots
        .filter(({ lot }) => targetLotIds.includes(lot.id))
        .map((dl) => (guide.unreliableLotIds?.includes(dl.lot.id) ? hideUnreliable(dl) : dl)),
      reviews,
    }
  })

/** 비교 주차장을 바꿔 배포하면 옛 캐시를 읽지 않게 하는 값 */
const GUIDE_LOTS_HASH = [
  ...EDITORIAL_GUIDES.map((g) => [g.slug, g.destinationId, ...g.comparisonLotIds].join()).join(';'),
]
  .reduce((h, ch) => (Math.imul(h, 31) + ch.charCodeAt(0)) >>> 0, 7)
  .toString(36)

/** 목록 카드의 작은 분포 그림에 쓸 점. 슬러그 → 목적지를 0,0 으로 두고 1km 를 1 로 줄인 좌표 */
export type GuideMapDots = Record<string, [number, number][]>

export const fetchGuideMapDots = createServerFn({ method: 'GET' }).handler(
  (): Promise<GuideMapDots> =>
    cachedJson(`guide-map-dots-v1/${GUIDE_LOTS_HASH}`, 86400, async () => {
      const db = getDb()
      const list = (ids: string[]) =>
        sql.join(
          [...new Set(ids)].map((id) => sql`${id}`),
          sql`, `,
        )
      type Point = { id: string; lat: number; lng: number }
      const [places, lots] = (await Promise.all([
        db.all(
          sql`SELECT id, lat, lng FROM destinations WHERE id IN (${list(EDITORIAL_GUIDES.map((g) => g.destinationId))})`,
        ),
        db.all(
          sql`SELECT id, lat, lng FROM parking_lots WHERE id IN (${list(EDITORIAL_GUIDES.flatMap((g) => g.comparisonLotIds))})`,
        ),
      ])) as unknown as [Point[], Point[]]
      return toMapDots(EDITORIAL_GUIDES, places, lots)
    }),
)
