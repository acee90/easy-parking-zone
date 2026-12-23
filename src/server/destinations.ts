/**
 * 목적지 축 페이지 (#166) — /near/{목적지} 서버 함수
 *
 * destinations 테이블에 등록된 목적지를 읽는다.
 * db.run() 은 로컬 miniflare 에서 rows 가 비므로 db.all() 만 쓴다.
 */
import { createServerFn } from '@tanstack/react-start'
import { type SQL, sql } from 'drizzle-orm'
import { getDb } from '@/db'
import { toMapDots } from '@/lib/guide-fees'
import { HOME_DESTINATIONS } from '@/lib/home-destinations'
import { type DestinationPoint, nearestDestinations } from '@/lib/near/nearby'
import { getRegionForAddress } from '@/lib/parking-regions'
import { coreQueryString } from '@/lib/search-query'
import type {
  Destination,
  DestinationLink,
  DestinationLot,
  DestinationSummary,
} from '@/types/parking'
import { cachedJson } from './cache-json'
import { loadCuratedLotLinks } from './curated-lots'
import { loadDestinationLots } from './destination-lots'
import {
  type DestinationLinkRow,
  type DestinationRow,
  rowToDestination,
  rowToDestinationLink,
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
    return cachedJson('destination-directory-v2', 86400, async () => {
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

export interface HomeStation {
  lotCount: number
  /** 주변 주차장 전체의 위치. 역을 0,0 으로 두고 1km 를 1 로 줄인 좌표 */
  dots: [number, number][]
}

/** 홈에 놓은 역들의 주변 주차장 수와 분포. 목적지 id 로 찾는다. 목록을 다시 계산할 때만 바뀐다 */
export const fetchHomeStations = createServerFn({ method: 'GET' }).handler(
  (): Promise<Record<string, HomeStation>> => {
    const ids = HOME_DESTINATIONS.map((d) => d.id)
    return cachedJson(`home-stations-v1/${ids.join('_')}`, 86400, async () => {
      const db = getDb()
      const list = sql.join(
        ids.map((id) => sql`${id}`),
        sql`, `,
      )
      type Point = { id: string; lat: number; lng: number }
      const [places, lots] = (await Promise.all([
        db.all(sql`SELECT id, lat, lng, lot_count FROM destinations WHERE id IN (${list})`),
        db.all(
          sql`SELECT dl.destination_id, p.id, p.lat, p.lng
              FROM destination_lots dl JOIN parking_lots p ON p.id = dl.parking_lot_id
              WHERE dl.destination_id IN (${list})`,
        ),
      ])) as unknown as [(Point & { lot_count: number })[], (Point & { destination_id: string })[]]
      return Object.fromEntries(
        places.map((place) => {
          const near = lots.filter((l) => l.destination_id === place.id)
          const dots = toMapDots(
            [{ slug: place.id, destinationId: place.id, comparisonLotIds: near.map((l) => l.id) }],
            [place],
            near,
          )[place.id]
          // 같은 자리에 겹친 점은 하나만 그린다
          const unique = [...new Map(dots.map((d) => [d.join(), d])).values()]
          return [place.id, { lotCount: place.lot_count, dots: unique }]
        }),
      )
    })
  },
)
