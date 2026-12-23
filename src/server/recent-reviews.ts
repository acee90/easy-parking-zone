import { createServerFn } from '@tanstack/react-start'
import { sql } from 'drizzle-orm'
import { getDb } from '@/db'
import { type RecentReview, type RecentReviewRow, toRecentReviews } from '@/lib/recent-reviews'
import { cachedJson } from './cache-json'

const LIMIT = 12

/** 홈의 최근 후기. 지운 후기가 오래 남지 않게 10분만 캐시한다 */
export const fetchRecentReviews = createServerFn({ method: 'GET' }).handler(
  (): Promise<RecentReview[]> =>
    cachedJson('recent-reviews-v2', 600, async () => {
      // 한 사람이 같은 곳에 여러 번 남겨도 줄 수가 모자라지 않게 넉넉히 읽는다
      const rows = await getDb().all(
        sql`SELECT r.id, r.parking_lot_id, r.overall_score, r.comment, r.created_at, p.name, p.address
            FROM (SELECT * FROM user_reviews WHERE is_seed = 0 ORDER BY created_at DESC, id DESC LIMIT 60) r
            JOIN parking_lots p ON p.id = r.parking_lot_id
            ORDER BY r.created_at DESC, r.id DESC`,
      )
      return toRecentReviews(rows as unknown as RecentReviewRow[], LIMIT)
    }),
)
