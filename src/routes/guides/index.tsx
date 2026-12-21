import { createFileRoute, Link } from '@tanstack/react-router'
import { ArrowRight } from 'lucide-react'
import { EDITORIAL_GUIDES, GUIDE_INDEX_LASTMOD } from '@/lib/editorial-guides'
import { buildGuideIndexJsonLd } from '@/lib/guide-jsonld'
import { SITE_SEO_NAME } from '@/lib/site'

const CANONICAL = 'https://easy-parking.xyz/guides'
const TITLE = '핵심 목적지 주차 가이드 (2026) | 쉬운주차장'
const DESCRIPTION =
  '성수역·강남역·홍대입구역·여의도역·판교역·대전역·부산역 등 주요 목적지 주차장의 1·2·4시간 예상 요금, 공식 할인 조건, 진입 주의사항을 비교합니다.'

const REGION_ORDER = ['서울', '경기', '대전', '부산']

export const Route = createFileRoute('/guides/')({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: 'description', content: DESCRIPTION },
      {
        name: 'robots',
        content: 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1',
      },
      { property: 'og:title', content: TITLE },
      { property: 'og:description', content: DESCRIPTION },
      { property: 'og:type', content: 'website' },
      { property: 'og:url', content: CANONICAL },
      { property: 'og:image', content: 'https://easy-parking.xyz/og-image.png' },
      { property: 'og:site_name', content: SITE_SEO_NAME },
      { name: 'twitter:card', content: 'summary_large_image' },
      { name: 'twitter:title', content: TITLE },
      { name: 'twitter:description', content: DESCRIPTION },
      { name: 'twitter:image', content: 'https://easy-parking.xyz/og-image.png' },
    ],
  }),
  component: GuidesIndexPage,
})

function GuidesIndexPage() {
  const jsonLd = buildGuideIndexJsonLd(EDITORIAL_GUIDES)
  const regions = [
    ...REGION_ORDER,
    ...new Set(EDITORIAL_GUIDES.map((g) => g.region).filter((r) => !REGION_ORDER.includes(r))),
  ]
  const groups = regions
    .map((region) => ({
      region,
      id: `region-${region}`,
      guides: EDITORIAL_GUIDES.filter((g) => g.region === region),
    }))
    .filter((g) => g.guides.length > 0)

  return (
    <main className="min-h-screen bg-zinc-100 px-4 py-6 md:py-10">
      <link rel="canonical" href={CANONICAL} />
      <script
        type="application/ld+json"
        // biome-ignore lint/security/noDangerouslySetInnerHtml: JSON.stringify output is safe
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <div className="mx-auto max-w-5xl divide-y divide-zinc-100 rounded-[10px] bg-white">
        <header className="space-y-4 px-5 py-6 md:px-8">
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <Link to="/" className="hover:text-ink hover:underline">
              홈
            </Link>
            <span aria-hidden="true">›</span>
            <span className="font-medium text-ink">주차 가이드</span>
            <span aria-hidden="true">·</span>
            <span>
              최종 갱신 <time dateTime={GUIDE_INDEX_LASTMOD}>{GUIDE_INDEX_LASTMOD}</time>
            </span>
          </div>
          <div className="space-y-2">
            <h1 className="text-2xl font-extrabold tracking-tight text-ink md:text-3xl">
              핵심 목적지 주차 가이드 (2026)
            </h1>
            <p className="max-w-3xl text-[15px] leading-[1.65] text-ink-2">
              자주 찾는 지하철역과 상권 {EDITORIAL_GUIDES.length}곳의 주차장을 목적별로 추리고, 공식
              안내·공공데이터·이용자 후기의 출처를 구분해 1·2·4시간 예상 요금과 진입 주의사항을
              정리했습니다.
            </p>
          </div>
          <nav aria-label="지역 바로가기" className="flex flex-wrap gap-x-4 gap-y-2">
            {groups.map(({ id, region, guides }) => (
              <a
                key={id}
                href={`#${id}`}
                className="text-sm font-semibold text-primary hover:underline"
              >
                {region} ({guides.length})
              </a>
            ))}
          </nav>
        </header>

        {groups.map(({ id, region, guides }) => (
          <section
            key={id}
            id={id}
            aria-labelledby={`${id}-title`}
            className="scroll-mt-4 px-5 py-6 md:px-8"
          >
            <h2 id={`${id}-title`} className="text-lg font-extrabold text-ink">
              {region}{' '}
              <span className="text-sm font-normal text-muted-foreground">{guides.length}편</span>
            </h2>
            <ul className="mt-3 divide-y divide-zinc-100">
              {guides.map((guide) => (
                <li key={guide.slug} className="py-4 first:pt-2 last:pb-0">
                  <Link
                    to="/guides/$slug"
                    params={{ slug: guide.slug }}
                    className="group block space-y-1.5"
                  >
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h3 className="text-[16px] font-bold text-ink transition-colors group-hover:text-primary">
                        {guide.title}
                      </h3>
                      <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-primary">
                        가이드 보기
                        <ArrowRight className="size-3.5" />
                      </span>
                    </div>
                    <p className="line-clamp-2 text-sm leading-[1.6] text-ink-2">
                      {guide.metaDescription}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      선정 주차장 {guide.picks.length}곳 · 비교표 {guide.comparisonLotIds.length}곳
                      · <time dateTime={guide.updatedAt}>{guide.updatedAt}</time> 갱신
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}

        <section className="px-5 py-6 md:px-8">
          <p className="text-sm leading-relaxed text-ink-2">
            목록에 없는 역이나 상권은{' '}
            <Link to="/near" className="font-semibold text-primary hover:underline">
              전국 목적지별 주차장 찾기
            </Link>
            에서 반경 1km 비교표를 확인할 수 있습니다.
          </p>
        </section>
      </div>
    </main>
  )
}
