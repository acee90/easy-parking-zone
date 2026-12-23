import { createServerFn } from '@tanstack/react-start'
import { getRequest } from '@tanstack/react-start/server'
import { eq, sql } from 'drizzle-orm'
import { getDb, schema } from '@/db'
import { createAuth } from '@/lib/auth'
import { enqueueScoreRecompute } from '@/server/queues/score-recompute'

// --- Auth helpers ---

const isDev = process.env.NODE_ENV === 'development'

async function getSession(request: Request) {
  try {
    const auth = createAuth()
    return await auth.api.getSession({ headers: request.headers })
  } catch {
    return null
  }
}

async function requireAdmin(request: Request) {
  if (isDev) return 'dev-admin'

  const session = await getSession(request)
  if (!session?.user?.id) throw new Error('로그인 필요')

  const db = getDb()
  const user = await db
    .select({ isAdmin: schema.users.isAdmin })
    .from(schema.users)
    .where(eq(schema.users.id, session.user.id))
    .get()

  if (!user?.isAdmin) throw new Error('관리자 권한 필요')
  return session.user.id
}

// --- Types ---

export const checkAdminAccess = createServerFn({ method: 'GET' }).handler(async () => {
  const request = getRequest()
  if (isDev) return { isAdmin: true }

  if (!request) return { isAdmin: false }
  const session = await getSession(request)
  if (!session?.user?.id) return { isAdmin: false }

  const db = getDb()
  const user = await db
    .select({ isAdmin: schema.users.isAdmin })
    .from(schema.users)
    .where(eq(schema.users.id, session.user.id))
    .get()

  return { isAdmin: !!user?.isAdmin }
})

/** 시그널 목록 — 동적 WHERE + JOIN이 복잡하여 raw SQL 유지 */
export const searchParkingLots = createServerFn({ method: 'GET' })
  .inputValidator((input: { query: string }) => input)
  .handler(async ({ data }) => {
    const request = getRequest()
    if (!request) throw new Error('서버 요청 필요')
    await requireAdmin(request)

    const db = getDb()
    const q = `%${data.query}%`
    const rows = await db
      .select({
        id: schema.parkingLots.id,
        name: schema.parkingLots.name,
        address: schema.parkingLots.address,
      })
      .from(schema.parkingLots)
      .where(sql`${schema.parkingLots.name} LIKE ${q} OR ${schema.parkingLots.address} LIKE ${q}`)
      .orderBy(schema.parkingLots.name)
      .limit(10)

    return rows
  })

// --- 리뷰 모니터링 ---

export type ReviewSource = 'user' | 'clien' | 'all'

export interface AdminReviewItem {
  id: number
  parkingLotId: string
  parkingLotName: string
  authorName: string
  source: string
  overallScore: number | null
  comment: string | null
  sourceUrl: string | null
  createdAt: string
}

/** 리뷰 목록 — 동적 WHERE + 복합 JOIN으로 raw SQL 유지 */
export const fetchRecentReviews = createServerFn({ method: 'GET' })
  .inputValidator((input: { page?: number; limit?: number; source?: ReviewSource }) => input)
  .handler(async ({ data }) => {
    const request = getRequest()
    if (!request) throw new Error('서버 요청 필요')
    await requireAdmin(request)

    const { page = 1, limit = 30, source = 'all' } = data
    const offset = (page - 1) * limit
    const db = getDb()

    const cond =
      source === 'user'
        ? 'r.source_type IS NULL'
        : source === 'clien'
          ? "r.source_type = 'clien'"
          : '1=1'

    const [countRows, rows] = await Promise.all([
      db.all(sql.raw(`SELECT COUNT(*) as total FROM user_reviews r WHERE ${cond}`)),
      db.all(
        sql`SELECT r.id, r.parking_lot_id, p.name as lot_name,
              COALESCE(u.name, r.guest_nickname, '익명') as author_name,
              COALESCE(r.source_type, 'user') as source,
              r.overall_score, r.comment, r.source_url, r.created_at
       FROM user_reviews r
       JOIN parking_lots p ON p.id = r.parking_lot_id
       LEFT JOIN user u ON u.id = r.user_id
       WHERE ${sql.raw(cond)}
       ORDER BY r.created_at DESC
       LIMIT ${limit} OFFSET ${offset}`,
      ),
    ])
    const total = (countRows[0] as { total: number } | undefined)?.total ?? 0

    const items: AdminReviewItem[] = (
      rows as unknown as {
        id: number
        parking_lot_id: string
        lot_name: string
        author_name: string
        source: string
        overall_score: number | null
        comment: string | null
        source_url: string | null
        created_at: string
      }[]
    ).map((r) => ({
      id: r.id,
      parkingLotId: r.parking_lot_id,
      parkingLotName: r.lot_name,
      authorName: r.author_name,
      source: r.source,
      overallScore: r.overall_score,
      comment: r.comment,
      sourceUrl: r.source_url,
      createdAt: r.created_at,
    }))

    return { items, total, page, limit }
  })

export const fetchReviewStats = createServerFn({ method: 'GET' }).handler(async () => {
  const request = getRequest()
  if (!request) throw new Error('서버 요청 필요')
  await requireAdmin(request)

  const db = getDb()
  const rows = await db.all(
    sql`SELECT COALESCE(source_type, 'user') as source, COUNT(*) as cnt
       FROM user_reviews GROUP BY source`,
  )

  const counts: Record<string, number> = {}
  let total = 0
  for (const r of rows as unknown as { source: string; cnt: number }[]) {
    counts[r.source] = r.cnt
    total += r.cnt
  }

  return { total, counts }
})

export const adminDeleteReview = createServerFn({ method: 'POST' })
  .inputValidator((input: { reviewId: number }) => input)
  .handler(async ({ data }) => {
    const request = getRequest()
    if (!request) throw new Error('서버 요청 필요')
    await requireAdmin(request)

    const db = getDb()
    const [review] = await db
      .delete(schema.userReviews)
      .where(eq(schema.userReviews.id, data.reviewId))
      .returning({ parkingLotId: schema.userReviews.parkingLotId })

    if (review) {
      await enqueueScoreRecompute({ lotId: review.parkingLotId, reason: 'review_deleted' })
    }

    return { ok: true }
  })

// --- 웹 소스 관리 ---
