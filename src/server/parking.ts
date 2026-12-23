import { env } from 'cloudflare:workers'
import { createServerFn } from '@tanstack/react-start'
import { getRequest } from '@tanstack/react-start/server'
import { and, count, desc, eq, type SQL, sql } from 'drizzle-orm'
import { getDb, schema } from '@/db'
import {
  coreQueryString,
  type KakaoPlaceDocument,
  LOT_SEARCH_LIMIT,
  mergePlaces,
  normalizeSearchQuery,
  parseKakaoPlaces,
} from '@/lib/search-query'
import { cachedJson } from '@/server/cache-json'
import { loadActiveFieldEdits, mergeFieldEdits } from '@/server/field-edits-merge'
import { latBandSql } from '@/server/geo-sql'
import { ALL_DAY_FREE_SQL } from '@/server/parking-price-sql'
import { checkRateLimit } from '@/server/rate-limit'
import type { NearbyPlaceInfo, ParkingFilters, ParkingLot, Place } from '@/types/parking'
import { buildFilterClauses, type ParkingLotRow, rowToParkingLot } from './transforms'

/** 사이트 전체 통계 (1시간 Cache API 캐싱) */
export const fetchSiteStats = createServerFn({ method: 'GET' }).handler(
  async (): Promise<{
    parkingLots: number
    reviews: number
  }> => {
    const CACHE_KEY = 'https://easy-parking.xyz/__internal/site-stats-v2'
    const CACHE_TTL = 60 * 60 // 1시간

    const cache = typeof caches !== 'undefined' ? await caches.open('site-stats-v2') : null
    if (cache) {
      const cached = await cache.match(CACHE_KEY)
      if (cached)
        return cached.json() as Promise<{
          parkingLots: number
          reviews: number
        }>
    }

    const db = getDb()
    const statsRow = (await db.get(
      sql.raw(`SELECT
      (SELECT COUNT(*) FROM parking_lots) as parking_lots,
      (SELECT COUNT(*) FROM user_reviews WHERE is_seed = 0) as reviews`),
    )) as { parking_lots: number; reviews: number } | null

    const stats = {
      parkingLots: statsRow?.parking_lots ?? 0,
      reviews: statsRow?.reviews ?? 0,
    }

    if (cache) {
      await cache.put(
        CACHE_KEY,
        new Response(JSON.stringify(stats), {
          headers: {
            'Content-Type': 'application/json',
            'Cache-Control': `public, max-age=${CACHE_TTL}`,
          },
        }),
      )
    }

    return stats
  },
)

const LOT_ID_RE = /^[A-Za-z0-9_-]{1,64}$/
const MAX_NEAREST_IDS = 600

/**
 * 클라이언트가 고른 최근접 후보 id 로 목록을 조회한다 (B-1).
 *
 * 서버에서 bounds 전체를 거리순 정렬하면 rows_read 가 3.5~33배로 뛰어(09-11 실측)
 * 후보 선택은 클라이언트(메모리의 경량 포인트)가 하고, 서버는 PK 조회 + 필터 + 정렬만 한다.
 * id 600개는 URL 로 약 8.4KB 라 POST 로 받는다. id 는 패턴 검사 후 SQL 에 인라인한다
 * (D1 바인딩 한도 100개를 넘기 때문).
 */
export const fetchParkingLotsByIds = createServerFn({ method: 'POST' })
  .inputValidator(
    (input: {
      ids: string[]
      center: { lat: number; lng: number }
      filters?: ParkingFilters
    }): { ids: string[]; center: { lat: number; lng: number }; filters?: ParkingFilters } => {
      if (!Array.isArray(input.ids) || input.ids.length === 0 || input.ids.length > MAX_NEAREST_IDS)
        throw new Error('invalid ids')
      if (!input.ids.every((id) => typeof id === 'string' && LOT_ID_RE.test(id)))
        throw new Error('invalid id')
      if (!Number.isFinite(input.center?.lat) || !Number.isFinite(input.center?.lng))
        throw new Error('invalid center')
      return input
    },
  )
  .handler(async ({ data }) => {
    const db = getDb()
    const { where } = buildFilterClauses(data.filters)
    const { lat, lng } = data.center
    const dist = `((p.lat - ${lat}) * 111.0) * ((p.lat - ${lat}) * 111.0) + ((p.lng - ${lng}) * 88.0) * ((p.lng - ${lng}) * 88.0)`
    const idList = data.ids.map((id) => `'${id}'`).join(',')

    const rows = await db.all(
      sql.raw(
        `SELECT p.*,
          s.final_score as avg_score,
          COALESCE(s.review_count, 0) as review_count,
          s.reliability,
          p.verified_source
        FROM parking_lots p
        LEFT JOIN parking_lot_stats s ON s.parking_lot_id = p.id
        WHERE p.id IN (${idList})${where}
        ORDER BY ${dist}
        LIMIT 200`,
      ),
    )

    return (rows as unknown as ParkingLotRow[]).map(rowToParkingLot)
  })

/** 이름·주소·주변 장소 검색 — raw SQL (동적 WHERE + JOIN) */
export const searchParkingLots = createServerFn({ method: 'GET' })
  .inputValidator((input: { query: string }): { query: string } => {
    if (typeof input.query !== 'string' || input.query.length > 100)
      throw new Error('invalid query')
    return input
  })
  .handler(async ({ data }): Promise<ParkingLot[]> => {
    // 단어 분리: "스타필드 위례" → 각 단어가 모두 포함되어야 매칭
    // "석촌역 근처 주차장"처럼 탐색 표현이 붙으면 핵심 단어만 남긴다
    const { original, core } = normalizeSearchQuery(data.query)
    // 전체 주차장을 훑는 검색이다. 한 글자나 덜 쓴 글자(ㅅ)로는 찾지 않는다
    if (core.join('').length < 2 || /[ㄱ-ㅎㅏ-ㅣ]/.test(core.join(''))) return []

    // 부분 문자열 검색이라 인덱스를 못 타고 전체를 훑는다. 같은 검색어는 한 시간 결과를 공유한다.
    return cachedJson(`lot-search-v2/${encodeURIComponent(original.join(' '))}`, 3600, () =>
      loadLotSearch(original, core),
    )
  })

async function loadLotSearch(original: string[], core: string[]): Promise<ParkingLot[]> {
  // D1 의 LIKE 는 패턴이 50바이트(한글 16자)를 넘으면 실패해 instr 로 찾는다
  const has = (column: SQL, w: string) => sql`instr(lower(${column}), lower(${w})) > 0`
  const wordCondition = (w: string) =>
    sql`(${has(sql`p.name`, w)} OR ${has(sql`p.address`, w)} OR ${has(sql`p.poi_tags`, w)})`
  const coreCondition = sql.join(core.map(wordCondition), sql` AND `)
  const originalCondition = sql.join(original.map(wordCondition), sql` AND `)

  // core 조건은 original 조건보다 느슨하므로(original ⊆ core) 기존 결과는
  // 그대로 살아남고, 원본 검색어까지 만족하는 행이 앞에 온다.
  // 둘이 같으면 모든 행이 동순위라 정렬을 빼서 상한을 채우는 즉시 멈추게 한다.
  const orderBy =
    core.join(' ') === original.join(' ')
      ? sql``
      : sql`ORDER BY CASE WHEN ${originalCondition} THEN 0 ELSE 1 END`
  const rows = await getDb().all(
    sql`SELECT p.*,
          s.final_score as avg_score,
          COALESCE(s.review_count, 0) as review_count,
          s.reliability
        FROM parking_lots p
        LEFT JOIN parking_lot_stats s ON s.parking_lot_id = p.id
        WHERE ${coreCondition}
        ${orderBy}
        LIMIT ${LOT_SEARCH_LIMIT}`,
  )

  // 이름에 검색어가 있는 곳을 앞에 둔다. SQL 에서 정렬하면 늘 전체를 훑으므로 받은 뒤에 한다
  const named = (lot: ParkingLot) =>
    core.every((w) => lot.name.toLowerCase().includes(w.toLowerCase()))
  const lots = (rows as unknown as ParkingLotRow[]).map(rowToParkingLot)
  return [...lots.filter(named), ...lots.filter((lot) => !named(lot))]
}

/** 단일 주차장 상세 조회 (위키 페이지용) */
/**
 * 병합으로 사라진 lot id 를 남은 대표 lot 으로 풀어준다 (A-4, migration 0059).
 * 위키 loader 가 lot 을 못 찾았을 때만 부른다 — 정상 경로엔 조회가 추가되지 않는다.
 */
export const resolveLotRedirect = createServerFn({ method: 'GET' })
  .inputValidator((input: { id: string }): { id: string } => {
    if (!input.id || typeof input.id !== 'string' || input.id.length > 64)
      throw new Error('invalid id')
    return input
  })
  .handler(async ({ data }): Promise<{ id: string; name: string } | null> => {
    const db = getDb()
    try {
      const rows = (await db.all(
        sql`SELECT p.id, p.name
              FROM lot_redirects r
              JOIN parking_lots p ON p.id = r.to_id
             WHERE r.from_id = ${data.id}`,
      )) as unknown as Array<{ id: string; name: string }>
      return rows[0] ?? null
    } catch {
      // 표가 아직 없는 환경(로컬 등)에서는 지금처럼 404 로 떨어진다
      return null
    }
  })

export const fetchParkingDetail = createServerFn({ method: 'GET' })
  .inputValidator((input: { id: string }): { id: string } => {
    if (!input.id || typeof input.id !== 'string' || input.id.length > 64)
      throw new Error('invalid id')
    return input
  })
  .handler(async ({ data }) => {
    const request = getRequest()
    await checkRateLimit(env.RATE_LIMITER_DETAIL, request)

    const db = getDb()
    // 제보는 lot id 만 있으면 읽을 수 있어 원본과 나란히 부른다
    const [rows, edits] = await Promise.all([
      db.all(
        sql`SELECT p.*,
          s.final_score as avg_score,
          COALESCE(s.review_count, 0) as review_count,
          s.reliability,
          s.ai_summary,
          s.ai_summary_updated_at,
          s.ai_tip_pricing,
          s.ai_tip_visit,
          s.ai_tip_alternative
        FROM parking_lots p
        LEFT JOIN parking_lot_stats s ON s.parking_lot_id = p.id
        WHERE p.id = ${data.id}`,
      ),
      loadActiveFieldEdits(data.id),
    ])
    if (rows.length === 0) return null
    const base = rowToParkingLot(rows[0] as unknown as ParkingLotRow)

    // 유저 제보를 원본 위에 얹는다. 어느 칸이 제보값인지는 `fieldSources` 가 말한다 —
    // 배지·구조화 데이터·색인 판정이 모두 그걸 보고 갈린다
    const { lot, fieldSources } = mergeFieldEdits(base, edits)
    return { ...lot, fieldSources }
  })

/** 근처 주차장 조회 (위키 페이지용) */
export const fetchNearbyParkingLots = createServerFn({ method: 'GET' })
  .inputValidator(
    (input: {
      lat: number
      lng: number
      excludeId: string
      limit?: number
    }): { lat: number; lng: number; excludeId: string; limit?: number } => {
      if (!Number.isFinite(input.lat) || Math.abs(input.lat) > 90) throw new Error('invalid lat')
      if (!Number.isFinite(input.lng) || Math.abs(input.lng) > 180) throw new Error('invalid lng')
      if (input.limit !== undefined && (input.limit < 1 || input.limit > 50))
        throw new Error('invalid limit')
      return input
    },
  )
  .handler(async ({ data }) => {
    const db = getDb()
    const lim = data.limit ?? 5
    const delta = 0.01 // ~1km 반경
    const south = data.lat - delta
    const north = data.lat + delta
    const west = data.lng - delta
    const east = data.lng + delta
    const rows = await db.all(
      sql`SELECT p.*,
          s.final_score as avg_score,
          COALESCE(s.review_count, 0) as review_count,
          s.reliability
        FROM parking_lots p
        LEFT JOIN parking_lot_stats s ON s.parking_lot_id = p.id
        WHERE p.lat BETWEEN ${south} AND ${north}
          AND p.lng BETWEEN ${west} AND ${east}
          AND p.id != ${data.excludeId}
        ORDER BY ABS(p.lat - ${data.lat}) + ABS(p.lng - ${data.lng})
        LIMIT ${lim}`,
    )
    return (rows as unknown as ParkingLotRow[]).map(rowToParkingLot)
  })

/** 위키 상세 내부 링크용 관련 주차장 */
export const fetchRelatedParkingLots = createServerFn({ method: 'GET' })
  .inputValidator(
    (input: {
      lat: number
      lng: number
      address: string
      excludeId: string
      limit?: number
    }): { lat: number; lng: number; address: string; excludeId: string; limit?: number } => {
      if (!Number.isFinite(input.lat) || Math.abs(input.lat) > 90) throw new Error('invalid lat')
      if (!Number.isFinite(input.lng) || Math.abs(input.lng) > 180) throw new Error('invalid lng')
      if (!input.address || typeof input.address !== 'string') throw new Error('invalid address')
      if (!input.excludeId || typeof input.excludeId !== 'string')
        throw new Error('invalid excludeId')
      if (input.limit !== undefined && (input.limit < 1 || input.limit > 20))
        throw new Error('invalid limit')
      return input
    },
  )
  .handler(async ({ data }) => {
    const limit = data.limit ?? 8
    // 도심은 약 1km 안에서 자리가 다 찬다. 원 안에서 limit 건을 찾았으면 더 넓혀도 결과가 같다.
    const near = await loadLotsAround(data, RELATED_NEAR_DELTA, limit)
    const farthest = near[limit - 1]
    const isComplete =
      farthest !== undefined &&
      (farthest.lat - data.lat) ** 2 + (farthest.lng - data.lng) ** 2 <= RELATED_NEAR_DELTA ** 2
    const rows = isComplete ? near : await loadLotsAround(data, RELATED_FAR_DELTA, limit)

    return rows.map(rowToParkingLot)
  })

const RELATED_NEAR_DELTA = 0.01
const RELATED_FAR_DELTA = 0.04 // 대략 4km 내외 후보

async function loadLotsAround(
  { lat, lng, excludeId }: { lat: number; lng: number; excludeId: string },
  delta: number,
  limit: number,
): Promise<ParkingLotRow[]> {
  const south = lat - delta
  const north = lat + delta
  const rows = await getDb().all(
    sql`SELECT p.*,
          s.final_score as avg_score,
          COALESCE(s.review_count, 0) as review_count,
          s.reliability
        FROM parking_lots p
        LEFT JOIN parking_lot_stats s ON s.parking_lot_id = p.id
        WHERE p.id != ${excludeId}
          AND ${sql.raw(latBandSql('p.lat', south, north))}
          AND p.lat BETWEEN ${south} AND ${north}
          AND p.lng BETWEEN ${lng - delta} AND ${lng + delta}
        ORDER BY
          ((p.lat - ${lat}) * (p.lat - ${lat}) + (p.lng - ${lng}) * (p.lng - ${lng})) ASC,
          COALESCE(s.review_count, 0) DESC
        LIMIT ${limit}`,
  )
  return rows as unknown as ParkingLotRow[]
}

export const fetchTabCounts = createServerFn({ method: 'GET' })
  .inputValidator((input: { parkingLotId: string }) => input)
  .handler(async ({ data }) => {
    const reviews = await getDb()
      .select({
        count: count(),
        average: sql<number | null>`avg(${schema.userReviews.overallScore})`,
      })
      .from(schema.userReviews)
      .where(
        and(
          eq(schema.userReviews.parkingLotId, data.parkingLotId),
          eq(schema.userReviews.isSeed, false),
        ),
      )
      .get()

    return {
      reviews: reviews?.count ?? 0,
      realReviews: reviews?.count ?? 0,
      realReviewScore:
        reviews?.average != null ? Math.round(Number(reviews.average) * 10) / 10 : null,
    }
  })

export const fetchNearbyPlaces = createServerFn({ method: 'GET' })
  .inputValidator((input: { parkingLotId: string }): { parkingLotId: string } => input)
  .handler(async ({ data }): Promise<NearbyPlaceInfo[]> => {
    const db = getDb()
    const rows = await db
      .select({
        id: schema.nearbyPlaces.id,
        name: schema.nearbyPlaces.name,
        category: schema.nearbyPlaces.category,
        tip: schema.nearbyPlaces.tip,
        mentionCount: schema.nearbyPlaces.mentionCount,
        thumbnailUrl: schema.nearbyPlaces.thumbnailUrl,
      })
      .from(schema.nearbyPlaces)
      .where(eq(schema.nearbyPlaces.parkingLotId, data.parkingLotId))
      .orderBy(desc(schema.nearbyPlaces.mentionCount))
      .limit(10)

    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      category: row.category as NearbyPlaceInfo['category'],
      tip: row.tip ?? undefined,
      mentionCount: row.mentionCount,
      thumbnailUrl: row.thumbnailUrl ?? undefined,
    }))
  })

/** 지역 가이드 목록: 16개 반값여행 지역 통계 */
// 반값여행 가이드는 지역마다 주소 LIKE로 전체 테이블을 훑는다. 집계가 자주 바뀌지 않으므로 하루 캐시한다.
const GUIDE_CACHE_TTL = 60 * 60 * 24

export const fetchGuideList = createServerFn({ method: 'GET' }).handler(() =>
  cachedJson('halfprice-guide-list-v1', GUIDE_CACHE_TTL, loadGuideList),
)

async function loadGuideList() {
  const { REGIONS } = await import('@/lib/regions')

  // 지역마다 따로 세면 전체 테이블을 16번 훑는다. 한 번 훑으며 지역별 칸에 나눠 센다.
  // prefix는 REGIONS 상수라 sql.raw 안전.
  const columns = REGIONS.map(({ prefix }, i) => {
    const inRegion = `address LIKE '%${prefix}%'`
    return `SUM(${inRegion}) AS total_${i},
      SUM(${inRegion} AND ${ALL_DAY_FREE_SQL}) AS free_${i},
      ROUND(AVG(CASE WHEN ${inRegion} AND total_spaces > 0 THEN total_spaces END), 0) AS spaces_${i}`
  })
  const row = (await getDb().get(
    sql.raw(`SELECT ${columns.join(',\n')} FROM parking_lots p`),
  )) as Record<string, number | null> | null

  return REGIONS.map((region, i) => ({
    slug: region.slug,
    name: region.name,
    province: region.province,
    total: row?.[`total_${i}`] ?? 0,
    freeCount: row?.[`free_${i}`] ?? 0,
    avgSpaces: row?.[`spaces_${i}`] ?? 0,
  })).filter((r) => r.total > 0)
}

/** 지역 가이드 상세: 초보추천/무료/넓은 주차장 + 관광 스팟 */
export const fetchGuideDetail = createServerFn({ method: 'GET' })
  .inputValidator((input: { slug: string }): { slug: string } => input)
  .handler(async ({ data }) => {
    const { findRegion } = await import('@/lib/regions')
    const region = findRegion(data.slug)
    if (!region) return null
    return cachedJson(`halfprice-guide-detail-v1/${region.slug}`, GUIDE_CACHE_TTL, () =>
      loadGuideDetail(region),
    )
  })

async function loadGuideDetail(region: typeof import('@/lib/regions').REGIONS[number]) {
  const db = getDb()
  const prefix = region.prefix
  const likeClause = `(p.address LIKE '${prefix}%' OR p.address LIKE '%${prefix}%')`

  const [summaryRow, easyRows, freeRows, largeRows] = await Promise.all([
    db.get(
      sql.raw(
        `SELECT COUNT(*) as total,
            SUM(CASE WHEN ${ALL_DAY_FREE_SQL} THEN 1 ELSE 0 END) as free_count,
            ROUND(AVG(CASE WHEN total_spaces > 0 THEN total_spaces END), 0) as avg_spaces
          FROM parking_lots p WHERE ${likeClause}`,
      ),
    ) as Promise<{ total: number; free_count: number; avg_spaces: number | null }>,
    db.all(
      sql.raw(
        `SELECT p.*, s.final_score as avg_score,
            COALESCE(s.review_count, 0) as review_count,
            s.reliability
          FROM parking_lots p
          LEFT JOIN parking_lot_stats s ON s.parking_lot_id = p.id
          WHERE ${likeClause} AND (p.curation_tag = 'easy' OR s.final_score >= 3.5)
          ORDER BY s.final_score DESC LIMIT 10`,
      ),
    ),
    db.all(
      sql.raw(
        `SELECT p.*, s.final_score as avg_score,
            COALESCE(s.review_count, 0) as review_count,
            s.reliability
          FROM parking_lots p
          LEFT JOIN parking_lot_stats s ON s.parking_lot_id = p.id
          WHERE ${likeClause} AND ${ALL_DAY_FREE_SQL}
          ORDER BY p.total_spaces DESC LIMIT 10`,
      ),
    ),
    db.all(
      sql.raw(
        `SELECT p.*, s.final_score as avg_score,
            COALESCE(s.review_count, 0) as review_count,
            s.reliability
          FROM parking_lots p
          LEFT JOIN parking_lot_stats s ON s.parking_lot_id = p.id
          WHERE ${likeClause} AND p.total_spaces >= 200
          ORDER BY p.total_spaces DESC LIMIT 10`,
      ),
    ),
  ])

  return {
    region: { name: region.name, province: region.province, slug: region.slug },
    summary: {
      total: summaryRow?.total ?? 0,
      freeCount: summaryRow?.free_count ?? 0,
      avgSpaces: summaryRow?.avg_spaces ?? 0,
    },
    easy: (easyRows as unknown as ParkingLotRow[]).map(rowToParkingLot),
    free: (freeRows as unknown as ParkingLotRow[]).map(rowToParkingLot),
    large: (largeRows as unknown as ParkingLotRow[]).map(rowToParkingLot),
  }
}

/** 카카오 키워드 장소 검색 (목적지 → 주변 주차장 찾기용) */
export const searchPlaces = createServerFn({ method: 'GET' })
  .inputValidator((input: { query: string }): { query: string } => input)
  .handler(async ({ data }): Promise<Place[]> => {
    const apiKey = env.KAKAO_CLIENT_ID
    if (!apiKey) return []

    // "석촌역 근처 주차장" → 핵심 검색어 "석촌역"으로도 질의한다.
    // 카카오는 실시간 호출만 허용되므로 응답은 저장하지 않고 그대로 흘려보낸다.
    const originalQuery = data.query.trim()
    const coreQuery = coreQueryString(originalQuery)
    const queries = [coreQuery, originalQuery].filter(
      (q, i, arr) => q.length >= 2 && arr.indexOf(q) === i,
    )
    if (queries.length === 0) return []

    const fetchPlaces = async (query: string): Promise<Place[]> => {
      const url = `https://dapi.kakao.com/v2/local/search/keyword.json?query=${encodeURIComponent(query)}&size=5`
      const res = await fetch(url, { headers: { Authorization: `KakaoAK ${apiKey}` } })
      if (!res.ok) return []
      const json = (await res.json()) as { documents: KakaoPlaceDocument[] }
      return parseKakaoPlaces(json.documents)
    }

    const groups = await Promise.all(queries.map(fetchPlaces))
    return mergePlaces(...groups).slice(0, 5)
  })
