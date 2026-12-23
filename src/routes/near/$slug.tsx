import { createFileRoute, Link, notFound, redirect } from '@tanstack/react-router'
import { buildDestinationFaq, DestinationFaq } from '@/components/near/DestinationFaq'
import { DestinationHero } from '@/components/near/DestinationHero'
import { DestinationLotList, INITIAL_ROWS } from '@/components/near/DestinationLotList'
import { EasiestPicks, pickEasiest } from '@/components/near/EasiestPicks'
import { CuratedLotLinks } from '@/components/wiki/CuratedLotLinks'
import { SectionShell } from '@/components/wiki/SectionShell'
import {
  buildDestinationBreadcrumbJsonLd,
  buildDestinationDescription,
  buildDestinationJsonLd,
  buildDestinationTitle,
  getDestinationCanonicalUrl,
} from '@/lib/destination-jsonld'
import { getEditorialGuideByDestinationId } from '@/lib/editorial-guides'
import { isConfirmedFree } from '@/lib/free-parking'
import { getDestinationOgImageUrl } from '@/lib/og-image'
import { getRegionForAddress } from '@/lib/parking-regions'
import { SITE_SEO_NAME } from '@/lib/site'
import { parseDestinationIdFromSlug } from '@/lib/slug'
import {
  fetchCuratedLotLinks,
  fetchDestination,
  fetchDestinationLots,
  fetchNearbyDestinations,
} from '@/server/destinations'

/**
 * 목적지 페이지 /near/{목적지} (#166)
 *
 * 행이 있으면 발행이다. robots 분기가 없다 — noindex 상태를 두지 않기로 했다
 * (docs/exec-plans/issue-166-implementation-plan.md 0-1절).
 */
export const Route = createFileRoute('/near/$slug')({
  // 지도에서 핀을 고르면 방문 기록만 바뀐다. 그때 목록을 다시 받다가 실패하면 화면 전체가 오류로 바뀐다
  staleTime: Infinity,
  loader: async ({ params }) => {
    const id = parseDestinationIdFromSlug(params.slug)
    if (!id) throw notFound()
    const dest = await fetchDestination({ data: { id } })
    if (!dest) throw notFound()
    if (params.slug !== dest.slug) {
      throw redirect({ to: '/near/$slug', params: { slug: dest.slug }, statusCode: 301 })
    }
    const [lots, nearby, curated] = await Promise.all([
      fetchDestinationLots({ data: { destinationId: id } }),
      fetchNearbyDestinations({ data: { destinationId: id } }),
      fetchCuratedLotLinks(),
    ])
    return {
      dest: {
        ...dest,
        lotCount: lots.length,
        freeCount: lots.filter(({ lot }) => isConfirmedFree(lot)).length,
      },
      lots,
      nearby,
      curated,
    }
  },
  head: ({ loaderData }) => {
    const dest = loaderData?.dest
    const lots = loaderData?.lots ?? []
    if (!dest) return {}
    const easyCount = pickEasiest(lots).length
    const title = buildDestinationTitle(dest, easyCount)
    const desc = buildDestinationDescription(dest, lots)
    const canonicalUrl = getDestinationCanonicalUrl(dest)
    const ogImageUrl = getDestinationOgImageUrl(dest.id)
    const ogImageAlt = `${dest.name} 근처 주차장 분포 및 요금 요약`
    return {
      meta: [
        { title },
        { name: 'description', content: desc },
        {
          name: 'robots',
          content: 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1',
        },
        { property: 'og:title', content: title },
        { property: 'og:description', content: desc },
        { property: 'og:type', content: 'article' },
        { property: 'og:url', content: canonicalUrl },
        { property: 'og:image', content: ogImageUrl },
        { property: 'og:image:width', content: '1200' },
        { property: 'og:image:height', content: '630' },
        { property: 'og:image:alt', content: ogImageAlt },
        { property: 'og:site_name', content: SITE_SEO_NAME },
        { name: 'twitter:card', content: 'summary_large_image' },
        { name: 'twitter:title', content: title },
        { name: 'twitter:description', content: desc },
        { name: 'twitter:image', content: ogImageUrl },
      ],
    }
  },
  notFoundComponent: () => (
    <div className="min-h-screen flex flex-col items-center justify-center gap-4">
      <h1 className="text-2xl font-bold">아직 준비되지 않은 목적지입니다</h1>
      <Link to="/near" className="text-primary underline">
        다른 목적지 주변 주차장 찾기
      </Link>
    </div>
  ),
  component: DestinationPage,
})

function DestinationPage() {
  const { dest, lots, nearby, curated } = Route.useLoaderData()
  const region = getRegionForAddress(dest.address) ?? getRegionForAddress(lots[0]?.lot.address)
  // 비교표에 처음부터 보이는 주차장은 다시 걸지 않는다
  const listed = new Set(lots.slice(0, INITIAL_ROWS).map(({ lot }) => lot.id))
  const regionGuides = curated.filter((g) => g.region === region?.label && !listed.has(g.id))
  const easiest = pickEasiest(lots)
  const guide = getEditorialGuideByDestinationId(dest.id)
  const faq = buildDestinationFaq(dest, lots, easiest[0])
  const canonicalUrl = getDestinationCanonicalUrl(dest)
  const { place, list } = buildDestinationJsonLd(dest, lots)
  const breadcrumb = buildDestinationBreadcrumbJsonLd(dest)

  return (
    <div className="min-h-screen bg-zinc-100">
      {/* canonical/JSON-LD 는 wiki 와 같은 이유로 React 19 metadata hoisting 으로 head 에 넣는다 */}
      <link rel="canonical" href={canonicalUrl} />
      <script
        type="application/ld+json"
        // biome-ignore lint/security/noDangerouslySetInnerHtml: JSON.stringify output is safe
        dangerouslySetInnerHTML={{ __html: JSON.stringify(place) }}
      />
      <script
        type="application/ld+json"
        // biome-ignore lint/security/noDangerouslySetInnerHtml: JSON.stringify output is safe
        dangerouslySetInnerHTML={{ __html: JSON.stringify(list) }}
      />
      <script
        type="application/ld+json"
        // biome-ignore lint/security/noDangerouslySetInnerHtml: JSON.stringify output is safe
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumb) }}
      />
      {/* 주차장 상세페이지와 같은 흰 시트 1장 + 내부 디바이더 (표면 규칙 §4) */}
      <div className="mx-auto max-w-[680px] py-0 text-[16px] leading-[1.65] md:px-5 md:py-6">
        <div className="flex flex-col divide-y divide-zinc-100 bg-white md:rounded-[10px] [&>*]:px-4 [&>*]:py-6 [&>*:first-child]:pt-4 md:[&>*]:px-6">
          <div className="flex flex-col gap-3">
            <DestinationHero dest={dest} lots={lots} />
            <DestinationLotList key={dest.id} place={dest} lots={lots} />
          </div>
          <EasiestPicks picks={easiest} />
          {guide && (
            <section className="flex flex-col gap-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-block rounded-md bg-zinc-100 px-2 py-0.5 text-[13px] font-semibold text-ink">
                  주차 가이드
                </span>
                <Link
                  to="/guides/$slug"
                  params={{ slug: guide.slug }}
                  className="inline-flex min-h-11 items-center text-[17px] font-bold text-primary hover:underline"
                >
                  {guide.title} →
                </Link>
              </div>
              <p className="m-0 text-[15px] leading-[1.6] text-ink-2">{guide.metaDescription}</p>
            </section>
          )}
          {nearby.length > 0 && (
            <SectionShell large title="가까운 다른 목적지" sub="직선거리 순">
              <ul className="flex flex-wrap gap-x-5">
                {nearby.map((d) => (
                  <li key={d.id}>
                    <Link
                      to="/near/$slug"
                      params={{ slug: d.slug }}
                      className="inline-flex min-h-11 items-center text-[15px] font-semibold text-primary hover:underline"
                    >
                      {d.name} 근처 주차장
                    </Link>{' '}
                    <span className="text-[13px] tabular-nums text-muted-foreground">
                      {d.distanceM >= 1000
                        ? `${(d.distanceM / 1000).toFixed(1)}km`
                        : `${d.distanceM}m`}
                    </span>
                  </li>
                ))}
              </ul>
            </SectionShell>
          )}
          {region && (
            <CuratedLotLinks
              title={`${region.label}에서 방문 전 확인한 주차장`}
              description="요금·할인 조건을 운영기관 안내로 확인했거나, 운전자 후기로 진입과 출차를 살펴본 곳입니다."
              lots={regionGuides}
            />
          )}
          <DestinationFaq items={faq} />
          {(region || dest.source.startsWith('osm:')) && (
            <div className="flex flex-col gap-1">
              {region && (
                <Link
                  to="/wiki/region/$region"
                  params={{ region: region.label }}
                  className="inline-flex min-h-11 items-center self-start text-[15px] font-semibold text-ink underline underline-offset-2"
                >
                  {region.label} 지역 주차장 보기
                </Link>
              )}
              {dest.source.startsWith('osm:') && (
                <p className="m-0 text-[13px] text-muted-foreground">
                  목적지 좌표 © OpenStreetMap contributors (ODbL).
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
