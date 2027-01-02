import {
  createFileRoute,
  Link,
  notFound,
  redirect,
  stripSearchParams,
} from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { sql } from 'drizzle-orm'
import { ChevronLeft, ChevronRight, MapPin } from 'lucide-react'
import { z } from 'zod'
import { getDb } from '@/db'
import { getRegionByLabel } from '@/lib/parking-regions'
import { makeParkingSlug } from '@/lib/slug'
import { sharedJson } from '@/server/cache-json'
import { INDEXABLE_LOT_SQL } from '@/server/indexable-lot'

const allLotsSearchSchema = z.object({
  // page=0/음수는 min(1) 실패 → catch(1)로 보정 (OFFSET 음수/크롤 트랩 방지)
  page: z.number().int().min(1).catch(1).optional(),
  // 지역·구 필터는 종료했다. 기존 주소를 지역 허브로 보내기 위해서만 읽는다.
  region: z.string().optional(),
  district: z.string().optional(),
})

const PAGE_SIZE = 100
const PAGE_GROUP_SIZE = 10
const SITE_BASE = 'https://easy-parking.xyz'

/** 페이지별 self-canonical URL. page=1은 쿼리 생략. */
function buildAllLotsCanonical(page: number): string {
  return page > 1 ? `${SITE_BASE}/wiki/all?page=${page}` : `${SITE_BASE}/wiki/all`
}

function buildAllLotsTitle(page: number): string {
  const base = '전체 주차장 목록'
  return `${page > 1 ? `${base} (${page}페이지)` : base} | 쉬운주차장`
}

function buildAllLotsDescription(page: number): string {
  const base = '전국 주차장의 요금·운영시간·주차 난이도를 한 곳에서 비교하세요.'
  return page > 1 ? `${base} 전체 목록 ${page}페이지입니다.` : base
}

const fetchAllLots = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => z.object({ page: z.number().int().min(1) }).parse(data))
  .handler(async ({ data: { page } }) => {
    const db = getDb()
    const offset = (page - 1) * PAGE_SIZE

    // 사이트맵에 선별한 곳 외에도 이용자가 기존 목록을 계속 탐색할 수 있게 한다.
    // 전체를 훑고 정렬하므로 모든 페이지와 지점이 같은 결과를 하루 동안 공유한다.
    const ids = await sharedJson('wiki-all-ids-v1', 86400, async () => {
      const rows = await db.all<{ id: string }>(sql`
        SELECT p.id FROM parking_lots p
        LEFT JOIN parking_lot_stats s ON s.parking_lot_id = p.id
        WHERE ${sql.raw(INDEXABLE_LOT_SQL)}
        ORDER BY COALESCE(s.final_score, 0) DESC, p.total_spaces DESC, p.id
      `)
      return rows.map((row) => row.id)
    })
    const pageIds = ids.slice(offset, offset + PAGE_SIZE)
    const lots = await db.all<{ id: string; name: string; address: string }>(sql`
      SELECT p.id, p.name, p.address
      FROM json_each(${JSON.stringify(pageIds)}) AS page
      JOIN parking_lots p ON p.id = page.value
      ORDER BY page.key
    `)

    return { lots, totalCount: ids.length, page, pageSize: PAGE_SIZE }
  })

export const Route = createFileRoute('/wiki/all')({
  validateSearch: (search) => allLotsSearchSchema.parse(search),
  search: { middlewares: [stripSearchParams<z.infer<typeof allLotsSearchSchema>>({ page: 1 })] },
  // 지역·구 필터 목록은 요청마다 주소 LIKE로 전체 테이블을 훑어 D1 읽기 한도를 소진했다.
  // 기존 주소는 같은 지역 허브(없으면 전체 목록)로 영구 이동한다.
  beforeLoad: ({ search: { region, district } }) => {
    if (!region && !district) return
    const regionDef = getRegionByLabel(region)
    if (regionDef) {
      throw redirect({
        to: '/wiki/region/$region',
        params: { region: regionDef.label },
        statusCode: 301,
      })
    }
    throw redirect({ to: '/wiki/all', search: {}, statusCode: 301 })
  },
  loaderDeps: ({ search: { page } }) => ({ page: page ?? 1 }),
  loader: async ({ deps }) => {
    const data = await fetchAllLots({ data: deps })
    // 범위 밖 page는 빈 목록을 200으로 돌려주는 soft 404가 되므로 명시적으로 404를 낸다.
    // (page=1은 결과가 없어도 유효한 "0건" 상태다.)
    if (data.page > 1 && data.lots.length === 0) throw notFound()
    return data
  },
  head: ({ loaderData }) => {
    const page = loaderData?.page ?? 1
    const title = buildAllLotsTitle(page)
    const description = buildAllLotsDescription(page)
    // 전체 목록 1페이지만 색인. 2페이지 이상은 thin 중복 방지로 noindex.
    // follow는 유지해 상세 페이지 링크는 계속 크롤되게 한다.
    const robots =
      page > 1
        ? 'noindex, follow'
        : 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1'
    return {
      meta: [
        { title },
        { name: 'description', content: description },
        { name: 'robots', content: robots },
        { property: 'og:title', content: title },
        { property: 'og:description', content: description },
        { property: 'og:type', content: 'website' },
        { property: 'og:url', content: buildAllLotsCanonical(page) },
      ],
    }
  },
  component: AllLotsPage,
})

function AllLotsPage() {
  const { lots, totalCount, page, pageSize } = Route.useLoaderData()
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize))
  const groupStart = Math.floor((page - 1) / PAGE_GROUP_SIZE) * PAGE_GROUP_SIZE + 1
  const pages = Array.from(
    { length: Math.min(PAGE_GROUP_SIZE, totalPages - groupStart + 1) },
    (_, i) => groupStart + i,
  )
  const groupStarts = Array.from(
    { length: Math.ceil(totalPages / PAGE_GROUP_SIZE) },
    (_, i) => 1 + i * PAGE_GROUP_SIZE,
  )
  // head links가 SSR 직렬화되지 않아 canonical은 React 19 metadata hoisting으로 렌더.
  const canonicalUrl = buildAllLotsCanonical(page)

  return (
    <div className="min-h-screen bg-zinc-100 py-8">
      <link rel="canonical" href={canonicalUrl} />
      <div className="mx-auto max-w-4xl px-4">
        <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold">전체 주차장 목록</h1>
            <p className="text-sm text-muted-foreground">
              총 {totalCount.toLocaleString()}개의 주차장 정보가 있습니다.
            </p>
          </div>
          <Link to="/wiki" className="text-sm text-primary hover:underline">
            위키 홈으로
          </Link>
        </div>

        <div className="divide-y divide-zinc-100 rounded-2xl bg-white overflow-hidden">
          {lots.map((lot) => (
            <Link
              key={lot.id}
              to="/wiki/$slug"
              params={{ slug: makeParkingSlug(lot.name, lot.id) }}
              className="flex items-center justify-between p-4 transition-colors hover:bg-zinc-50 active:bg-zinc-100"
            >
              <div className="min-w-0 flex-1">
                <div className="font-bold text-zinc-900 truncate">{lot.name}</div>
                <div className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                  <MapPin className="size-3" />
                  <span className="truncate">{lot.address}</span>
                </div>
              </div>
              <ChevronRight className="size-4 text-zinc-300" />
            </Link>
          ))}
        </div>

        {totalPages > 1 && (
          <nav aria-label="주차장 목록 페이지" className="mt-8 space-y-3 text-center">
            <p className="text-sm text-muted-foreground">
              {page} / {totalPages}페이지
            </p>
            <div className="flex flex-wrap items-center justify-center gap-1">
              {page > 1 && (
                <Link
                  to="/wiki/all"
                  search={{ page: page - 1 }}
                  aria-label="이전 페이지"
                  className="rounded-md p-2 hover:bg-white"
                >
                  <ChevronLeft className="size-4" />
                </Link>
              )}
              {pages.map((n) =>
                n === page ? (
                  <span
                    key={n}
                    aria-current="page"
                    className="min-w-8 rounded-md bg-primary p-2 text-sm font-semibold text-white"
                  >
                    {n}
                  </span>
                ) : (
                  <Link
                    key={n}
                    to="/wiki/all"
                    search={{ page: n }}
                    aria-label={`${n}페이지`}
                    className="min-w-8 rounded-md p-2 text-sm hover:bg-white hover:underline"
                  >
                    {n}
                  </Link>
                ),
              )}
              {page < totalPages && (
                <Link
                  to="/wiki/all"
                  search={{ page: page + 1 }}
                  aria-label="다음 페이지"
                  className="rounded-md p-2 hover:bg-white"
                >
                  <ChevronRight className="size-4" />
                </Link>
              )}
            </div>
            {groupStarts.length > 1 && (
              <details className="mx-auto max-w-xl rounded-md bg-white px-3 py-2">
                <summary className="cursor-pointer text-sm font-medium text-primary">
                  페이지 구간 선택
                </summary>
                <ul className="mt-2 flex flex-wrap justify-center gap-x-4 gap-y-1">
                  {groupStarts.map((start) => (
                    <li key={start}>
                      <Link
                        to="/wiki/all"
                        search={{ page: start }}
                        className="inline-block py-1 text-sm text-primary hover:underline"
                      >
                        {start}–{Math.min(start + PAGE_GROUP_SIZE - 1, totalPages)}페이지
                      </Link>
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </nav>
        )}
      </div>
    </div>
  )
}
