import { createFileRoute, Link, notFound } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { sql } from 'drizzle-orm'
import { ChevronRight } from 'lucide-react'
import { z } from 'zod'
import { DistrictLinks } from '@/components/wiki/DistrictLinks'
import { LotLinkList } from '@/components/wiki/LotLinkList'
import { getDb } from '@/db'
import { openSearch } from '@/lib/open-search'
import { districtPath, getRegionByLabel } from '@/lib/parking-regions'
import { SITE_SEO_NAME } from '@/lib/site'
import { countDistricts, loadIndexableLots, MIN_DISTRICT_LOTS } from '@/server/indexable-lots'
import { fetchLotRows, toLotLinks } from '@/server/lot-links'
import { computeRegionStats, type RegionStatsRow } from '@/server/region-stats'

const SITE_BASE = 'https://easy-parking.xyz'

/** 시군구 안의 색인 대상 상세를 모두 잇는다. 가장 많은 곳이 200곳 남짓이라 한 페이지에 담는다. */
const fetchDistrict = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) =>
    z.object({ region: z.string(), district: z.string() }).parse(data),
  )
  .handler(async ({ data }) => {
    const region = getRegionByLabel(data.region)
    if (!region) throw notFound()
    const all = await loadIndexableLots((query) => getDb().all(sql.raw(query)))
    const ids = all
      .filter((lot) => lot.region === region.label && lot.district === data.district)
      .map((lot) => lot.id)
    if (ids.length === 0) throw notFound()
    const rows = await fetchLotRows(ids)
    const { feeMedian, feeCount, hours24, hoursKnown } = computeRegionStats(
      rows as unknown as RegionStatsRow[],
      region.prefixes,
    )
    return {
      region: region.label,
      district: data.district,
      lots: toLotLinks(rows),
      indexable: rows.length >= MIN_DISTRICT_LOTS,
      stats: { feeMedian, feeCount, hours24, hoursKnown },
      siblings: countDistricts(all, region.label).filter(({ name }) => name !== data.district),
    }
  })

export const Route = createFileRoute('/wiki/region/$region_/$district')({
  loader: ({ params }) => fetchDistrict({ data: params }),
  head: ({ loaderData }) => {
    if (!loaderData) return {}
    const { region, district, lots, indexable } = loaderData
    const title = `${region} ${district} 주차장 ${lots.length}곳 요금·운영시간 비교 | 쉬운주차장`
    const examples = [...new Set(lots.map((lot) => lot.name))].slice(0, 3).join(', ')
    const description = `${region} ${district} 주차장 ${lots.length}곳의 위치, 주차면 수, 요금을 한눈에 비교하세요. ${examples} 등.`
    return {
      meta: [
        { title },
        { name: 'description', content: description },
        {
          name: 'robots',
          content: indexable
            ? 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1'
            : 'noindex, follow',
        },
        { property: 'og:title', content: title },
        { property: 'og:description', content: description },
        { property: 'og:type', content: 'website' },
        { property: 'og:url', content: `${SITE_BASE}${districtPath(region, district)}` },
        { property: 'og:site_name', content: SITE_SEO_NAME },
      ],
    }
  },
  component: DistrictPage,
})

function DistrictPage() {
  const { region, district, lots, stats, siblings } = Route.useLoaderData()
  const canonicalUrl = `${SITE_BASE}${districtPath(region, district)}`
  const breadcrumbJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { name: '주차장 둘러보기', item: `${SITE_BASE}/wiki` },
      {
        name: `${region} 주차장`,
        item: `${SITE_BASE}/wiki/region/${encodeURIComponent(region)}`,
      },
      { name: `${district} 주차장`, item: canonicalUrl },
    ].map((item, index) => ({ '@type': 'ListItem', position: index + 1, ...item })),
  }

  return (
    <div className="min-h-screen bg-zinc-100">
      {/* head links가 SSR 직렬화되지 않아 canonical은 React 19 metadata hoisting으로 렌더. */}
      <link rel="canonical" href={canonicalUrl} />
      <script
        type="application/ld+json"
        // biome-ignore lint/security/noDangerouslySetInnerHtml: JSON.stringify output is safe
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <div className="mx-auto max-w-4xl space-y-6 px-4 py-6">
        <section className="space-y-2">
          <nav
            aria-label="breadcrumb"
            className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground"
          >
            <Link to="/wiki" className="transition-colors hover:text-foreground hover:underline">
              둘러보기
            </Link>
            <ChevronRight className="size-3 shrink-0" />
            <Link
              to="/wiki/region/$region"
              params={{ region }}
              className="transition-colors hover:text-foreground hover:underline"
            >
              {region} 주차장
            </Link>
            <ChevronRight className="size-3 shrink-0" />
            <span className="font-medium text-foreground">{district}</span>
          </nav>
          <h1 className="text-2xl font-bold leading-tight tracking-tight md:text-3xl">
            {region} {district} 주차장
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
            후기나 요금·운영시간 정보가 있는 주차장 {lots.length.toLocaleString()}곳입니다.
            {stats.feeMedian !== null &&
              ` 1시간 요금을 계산할 수 있는 유료 주차장 ${stats.feeCount.toLocaleString()}곳의 중앙값은 ${stats.feeMedian.toLocaleString()}원입니다.`}
            {stats.hours24 > 0 &&
              ` 평일 운영시간이 확인된 ${stats.hoursKnown.toLocaleString()}곳 중 ${stats.hours24.toLocaleString()}곳이 24시간 운영합니다.`}
          </p>
          <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
            {district}의 모든 주차장은 아닙니다. 찾는 곳이 없으면{' '}
            <button
              type="button"
              onClick={openSearch}
              className="cursor-pointer font-semibold text-primary underline-offset-2 hover:underline"
            >
              이름이나 주소로 검색
            </button>
            해 보세요.
          </p>
        </section>
        <LotLinkList key={`${region}/${district}`} viewKey={`${region}/${district}`} lots={lots} />
        <DistrictLinks title={`${region} 다른 지역 주차장`} region={region} districts={siblings} />
      </div>
    </div>
  )
}
