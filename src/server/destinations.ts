/**
 * 목적지 축 페이지 (#166) — /near/{목적지} 서버 함수
 *
 * destinations 테이블에 등록된 목적지를 읽는다.
 * db.run() 은 로컬 miniflare 에서 rows 가 비므로 db.all() 만 쓴다.
 */
import { env } from 'cloudflare:workers'
import { createServerFn } from '@tanstack/react-start'
import { getRequest } from '@tanstack/react-start/server'
import { type SQL, sql } from 'drizzle-orm'
import { getDb } from '@/db'
import { HOME_DESTINATIONS } from '@/lib/home-destinations'
import { attachQuotes, type HomeArea, type LotQuotes, pickHomeArea } from '@/lib/home-lots'
import { dedupeTwins, distanceMeters } from '@/lib/near/gate'
import { type DestinationPoint, nearestDestinations } from '@/lib/near/nearby'
import { walkMinutes } from '@/lib/parking-fee'
import { getRegionForAddress } from '@/lib/parking-regions'
import { coreQueryString } from '@/lib/search-query'
import { latBandSql } from '@/server/geo-sql'
import { checkRateLimit } from '@/server/rate-limit'
import type {
  Destination,
  DestinationLink,
  DestinationLot,
  DestinationSummary,
  ParkingLot,
} from '@/types/parking'
import { cachedJson, sharedJson } from './cache-json'
import { loadCuratedLotLinks } from './curated-lots'
import { loadDestinationLots } from './destination-lots'
import {
  type DestinationLinkRow,
  type DestinationRow,
  type ParkingLotRow,
  rowToDestination,
  rowToDestinationLink,
  rowToParkingLot,
} from './transforms'

const DEST_ID = /^D-\d{1,8}$/

function validateDestinationId(input: { destinationId: string }) {
  if (!DEST_ID.test(input.destinationId)) throw new Error('invalid destinationId')
  return input
}

/** 페이지 loader. 없으면 null → 라우트가 notFound() */
export const fetchDestination = createServerFn({ method: 'GET' })
  .inputValidator((input: { id: string }): { id: string } => {
    if (!DEST_ID.test(input.id)) throw new Error('invalid id')
    return input
  })
  .handler(async ({ data }): Promise<Destination | null> => {
    const db = getDb()
    const rows = await db.all(
      sql`SELECT id, name, slug, category, lat, lng, address, lot_count, free_count, published_at, source
          FROM destinations WHERE id = ${data.id} LIMIT 1`,
    )
    const row = (rows as unknown as DestinationRow[])[0]
    return row ? rowToDestination(row) : null
  })

/** 비교표. 미리 계산된 destination_lots 를 rank 순으로 */
export const fetchDestinationLots = createServerFn({ method: 'GET' })
  .inputValidator(validateDestinationId)
  .handler(({ data }): Promise<DestinationLot[]> => loadDestinationLots(data.destinationId))

/** 주차장 상세페이지의 "이 주차장으로 갈 수 있는 곳". idx_destination_lots_lot 을 탄다 */
export const fetchDestinationsForLot = createServerFn({ method: 'GET' })
  .inputValidator((input: { parkingLotId: string }): { parkingLotId: string } => {
    if (!input.parkingLotId || input.parkingLotId.length > 64)
      throw new Error('invalid parkingLotId')
    return input
  })
  .handler(async ({ data }): Promise<DestinationLink[]> => {
    const db = getDb()
    const rows = await db.all(
      sql`SELECT d.id, d.name, d.slug, d.category, dl.distance_m
          FROM destination_lots dl
          JOIN destinations d ON d.id = dl.destination_id
          WHERE dl.parking_lot_id = ${data.parkingLotId}
          ORDER BY dl.distance_m ASC
          LIMIT 6`,
    )
    return (rows as unknown as DestinationLinkRow[]).map(rowToDestinationLink)
  })

/**
 * 목적지 페이지의 "가까운 다른 목적지". 목적지끼리 서로 이어 크롤러가 목록을 거치지 않고도 닿게 한다.
 * 좌표 목록 한 번(수백 행)을 캐시하고 거리는 메모리에서 계산한다.
 */
export const fetchNearbyDestinations = createServerFn({ method: 'GET' })
  .inputValidator(validateDestinationId)
  .handler(async ({ data }): Promise<DestinationLink[]> => {
    const points = await cachedJson('destination-points-v1', 3600, async () => {
      const rows = await getDb().all(
        sql`SELECT id, name, slug, category, lat, lng FROM destinations WHERE lat IS NOT NULL AND lng IS NOT NULL`,
      )
      return (
        rows as unknown as Array<
          Omit<DestinationLinkRow, 'distance_m'> & { lat: number; lng: number }
        >
      ).map(({ lat, lng, ...row }): DestinationPoint => {
        const { distanceM: _, ...link } = rowToDestinationLink({ ...row, distance_m: 0 })
        return { ...link, lat: Number(lat), lng: Number(lng) }
      })
    })
    return nearestDestinations(points, data.destinationId, 8)
  })

/** 확인을 마친 주차장 상세(사이트맵 대상) 링크. 지역 허브와 목적지 페이지가 쓴다. */
export const fetchCuratedLotLinks = createServerFn({ method: 'GET' }).handler(() =>
  loadCuratedLotLinks(),
)

interface SummaryRow {
  id: string
  name: string
  slug: string
  category: string
  lot_count: number
  free_count: number
  nearest_address: string | null
  address: string | null
}

function rowToSummary(r: SummaryRow): DestinationSummary {
  return {
    id: r.id,
    name: r.name,
    slug: r.slug,
    category: (['station', 'market', 'mall', 'tourist'].includes(r.category)
      ? r.category
      : 'tourist') as Destination['category'],
    lotCount: r.lot_count,
    freeCount: r.free_count,
    region:
      (getRegionForAddress(r.address) ?? getRegionForAddress(r.nearest_address))?.label ?? null,
  }
}

/**
 * 검색창 자동완성용. "석촌역", "석촌역 근처 주차장", "석촌 역" 모두 석촌역 페이지로 이어진다.
 * 탐색 표현("근처", "주차장" …)은 #164 의 정규화로 걷어내고, 이름과 alias 양쪽을 본다. 최대 3건.
 */
export const searchDestinations = createServerFn({ method: 'GET' })
  .inputValidator((input: { query: string }): { query: string } => {
    if (typeof input.query !== 'string' || input.query.length > 100)
      throw new Error('invalid query')
    return input
  })
  .handler(async ({ data }): Promise<DestinationSummary[]> => {
    const core = coreQueryString(data.query).replace(/\s+/g, '')
    if (core.length < 2) return []
    const db = getDb()
    // D1 의 LIKE 는 패턴이 50바이트(한글 16자)를 넘으면 실패한다. 긴 주소도 받도록 instr 로 찾는다
    const has = (name: SQL) => sql`instr(lower(REPLACE(${name}, ' ', '')), lower(${core})) > 0`
    const rows = await db.all(
      sql`SELECT d.id, d.name, d.slug, d.category, d.address, d.lot_count, d.free_count,
            (SELECT p.address FROM destination_lots dl JOIN parking_lots p ON p.id = dl.parking_lot_id
              WHERE dl.destination_id = d.id ORDER BY dl.rank LIMIT 1) AS nearest_address
          FROM destinations d
          WHERE ${has(sql`d.name`)}
             OR EXISTS (SELECT 1 FROM destination_aliases a
                        WHERE a.destination_id = d.id AND ${has(sql`a.alias`)})
          ORDER BY (REPLACE(d.name, ' ', '') = ${core}) DESC, d.lot_count DESC
          LIMIT 3`,
    )
    return (rows as unknown as SummaryRow[]).map(rowToSummary)
  })

/**
 * /near 목록 페이지. 발행된 전부 (수백 건 규모라 페이지네이션 없음).
 * 개수는 목록을 다시 계산할 때만 바뀌므로 하루 캐시한다.
 */
export const fetchDestinationIndex = createServerFn({ method: 'GET' }).handler(
  async (): Promise<DestinationSummary[]> => {
    return sharedJson('destination-directory-v2', 86400, async () => {
      const db = getDb()
      const rows = await db.all(
        sql`SELECT d.id, d.name, d.slug, d.category, d.address, d.lot_count, d.free_count,
            (SELECT p.address FROM destination_lots dl JOIN parking_lots p ON p.id = dl.parking_lot_id
              WHERE dl.destination_id = d.id ORDER BY dl.rank LIMIT 1) AS nearest_address
          FROM destinations d
          ORDER BY d.lot_count DESC, d.name ASC, d.id ASC`,
      )
      return (rows as unknown as SummaryRow[]).map(rowToSummary)
    })
  },
)

export interface HomeStation extends HomeArea {
  lotCount: number
}

/** 지역마다 크게 보여 주는 한 곳 아래에 놓는 주차장 수 */
const HOME_ROWS = 3
const NEARBY_ROWS = 7
const NEARBY_RADIUS_M = 1000

/** 주차장마다 글이 있는 가장 새 후기. 지운 후기가 오래 남지 않게 10분만 캐시한다 */
function loadQuotes(): Promise<LotQuotes> {
  return cachedJson('lot-quotes-v1', 600, async () => {
    const rows = (await getDb().all(
      sql`SELECT parking_lot_id, overall_score, comment FROM user_reviews
          WHERE is_seed = 0 AND comment <> '' ORDER BY created_at DESC, id DESC LIMIT 1000`,
    )) as unknown as { parking_lot_id: string; overall_score: number; comment: string }[]
    // 뒤집어 넣으면 같은 주차장에서 가장 새 후기가 남는다
    return Object.fromEntries(
      rows
        .reverse()
        .map((r) => [r.parking_lot_id, { score: r.overall_score, comment: r.comment.trim() }]),
    )
  })
}

/** 홈에 놓은 역마다 먼저 보여 줄 주차장. 목적지 id 로 찾는다 */
export const fetchHomeStations = createServerFn({ method: 'GET' }).handler(
  async (): Promise<Record<string, HomeStation>> => {
    const ids = HOME_DESTINATIONS.map((d) => d.id)
    const [areas, quotes] = await Promise.all([
      cachedJson(`home-stations-v4/${ids.join('_')}`, 21600, () =>
        Promise.all(
          ids.map(async (id): Promise<[string, HomeStation]> => {
            const lots = await loadDestinationLots(id)
            return [id, { lotCount: lots.length, ...pickHomeArea(lots, HOME_ROWS) }]
          }),
        ),
      ),
      loadQuotes().catch((): LotQuotes => ({})),
    ])
    return Object.fromEntries(
      areas
        .filter(([, area]) => area.lead !== null)
        .map(([id, area]) => [id, attachQuotes(area, quotes)]),
    )
  },
)

/** 「내 주변」을 읽는 칸의 크기(도). 약 1km 라 정확한 위치가 캐시 이름에 남지 않는다 */
const NEARBY_CELL = 0.01

/** 위치가 든 칸과 그 둘레 1km 의 주차장. 같은 동네에서 거듭 눌러도 한 시간에 한 번만 읽는다 */
function loadCellLots(lat: number, lng: number): Promise<ParkingLot[]> {
  const row = Math.floor(lat / NEARBY_CELL)
  const col = Math.floor(lng / NEARBY_CELL)
  return cachedJson(`home-nearby-v1/${row}_${col}`, 3600, async () => {
    const latPad = NEARBY_RADIUS_M / 111_000
    const lngPad = latPad / Math.max(0.1, Math.cos((lat * Math.PI) / 180))
    const south = row * NEARBY_CELL - latPad
    const north = (row + 1) * NEARBY_CELL + latPad
    const rows = (await getDb().all(
      sql`SELECT p.*, s.final_score AS avg_score, COALESCE(s.review_count, 0) AS review_count,
            s.reliability
          FROM parking_lots p
          LEFT JOIN parking_lot_stats s ON s.parking_lot_id = p.id
          WHERE ${sql.raw(latBandSql('p.lat', south, north))}
            AND p.lat BETWEEN ${south} AND ${north}
            AND p.lng BETWEEN ${col * NEARBY_CELL - lngPad} AND ${(col + 1) * NEARBY_CELL + lngPad}
          ORDER BY p.id`,
    )) as unknown as ParkingLotRow[]
    return rows.map(rowToParkingLot)
  })
}

/** 「내 주변」. 위치는 저장하지 않고, 주소창과 접속 기록에 남지 않게 POST 로 받는다 */
export const fetchHomeNearby = createServerFn({ method: 'POST' })
  .inputValidator((input: { lat: number; lng: number }): { lat: number; lng: number } => {
    if (!Number.isFinite(input.lat) || Math.abs(input.lat) > 90) throw new Error('invalid lat')
    if (!Number.isFinite(input.lng) || Math.abs(input.lng) > 180) throw new Error('invalid lng')
    return input
  })
  .handler(async ({ data }): Promise<HomeArea> => {
    await checkRateLimit(env.RATE_LIMITER_POINTS, getRequest())
    const [cell, quotes] = await Promise.all([
      loadCellLots(data.lat, data.lng),
      loadQuotes().catch((): LotQuotes => ({})),
    ])
    const near = cell
      .map((lot) => ({ lot, m: Math.round(distanceMeters(data.lat, data.lng, lot.lat, lot.lng)) }))
      .filter(({ m }) => m <= NEARBY_RADIUS_M)
    // 출처만 다르게 두 번 들어온 주차장을 역 목록과 같은 기준으로 합친다
    const { kept } = dedupeTwins(
      near.map(({ lot }) => ({
        id: lot.id,
        name: lot.name,
        lat: lot.lat,
        lng: lot.lng,
        totalSpaces: lot.totalSpaces,
        isFree: lot.pricing.isFree,
        baseFee: lot.pricing.baseFee,
        evidenceSourceId: null,
      })),
    )
    const keptIds = new Set(kept.map((lot) => lot.id))
    const lots = near
      .filter(({ lot }) => keptIds.has(lot.id))
      .map(
        ({ lot, m }): DestinationLot => ({
          lot,
          distanceM: m,
          walkMinutes: walkMinutes(m / 1000),
          rank: 0,
          evidenceSourceId: null,
        }),
      )
    return attachQuotes(pickHomeArea(lots, NEARBY_ROWS), quotes)
  })
