import { createFileRoute, Link, notFound } from '@tanstack/react-router'
import { ArrowRight, ChevronRight, CircleUserRound, TriangleAlert } from 'lucide-react'
import { GuideFeeBars } from '@/components/guides/GuideFeeBars'
import { GuideLotLink } from '@/components/guides/GuideLotLink'
import { GuideMap } from '@/components/guides/GuideMap'
import { GuidePickList } from '@/components/guides/GuidePickList'
import { GuideQuickPicks } from '@/components/guides/GuideQuickPicks'
import { formatKoreanDate } from '@/components/guides/GuideRow'
import { GuideSection } from '@/components/guides/GuideSection'
import {
  EDITORIAL_GUIDES,
  type EditorialGuide,
  getEditorialGuide,
  getGuideCanonicalUrl,
} from '@/lib/editorial-guides'
import { quickPicks } from '@/lib/guide-fees'
import {
  buildGuideArticleJsonLd,
  buildGuideBreadcrumbJsonLd,
  buildGuideFaqJsonLd,
} from '@/lib/guide-jsonld'
import { getGuideOgImageUrl } from '@/lib/og-image'
import { SITE_SEO_NAME } from '@/lib/site'
import { fetchEditorialGuideData } from '@/server/guides'
import type { DestinationLot } from '@/types/parking'

export const Route = createFileRoute('/guides/$slug')({
  staleTime: Infinity,
  loader: async ({ params }) => {
    // 없는 주소는 서버 함수의 형식 검사에 걸려 500 이 되기 전에 404 로 끝낸다
    if (!getEditorialGuide(params.slug)) throw notFound()
    const data = await fetchEditorialGuideData({ data: { slug: params.slug } })
    if (!data) throw notFound()
    return data
  },
  head: ({ loaderData }) => {
    const guide = loaderData?.guide
    if (!guide) return {}
    const title = `${guide.title} | 쉬운주차장`
    const canonicalUrl = getGuideCanonicalUrl(guide.slug)
    const ogImageUrl = getGuideOgImageUrl(guide.slug)
    const ogImageAlt = `${guide.destinationName} 주변 주차장 분포 및 요금 요약`
    return {
      meta: [
        { title },
        { name: 'description', content: guide.metaDescription },
        {
          name: 'robots',
          content: 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1',
        },
        { property: 'og:title', content: title },
        { property: 'og:description', content: guide.metaDescription },
        { property: 'og:type', content: 'article' },
        { property: 'og:url', content: canonicalUrl },
        { property: 'og:image', content: ogImageUrl },
        { property: 'og:image:width', content: '1200' },
        { property: 'og:image:height', content: '630' },
        { property: 'og:image:alt', content: ogImageAlt },
        { property: 'og:site_name', content: SITE_SEO_NAME },
        { property: 'article:published_time', content: guide.publishedAt },
        { property: 'article:modified_time', content: guide.updatedAt },
        { name: 'twitter:card', content: 'summary_large_image' },
        { name: 'twitter:title', content: title },
        { name: 'twitter:description', content: guide.metaDescription },
        { name: 'twitter:image', content: ogImageUrl },
      ],
    }
  },
  notFoundComponent: () => (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-zinc-100 px-4">
      <h1 className="text-2xl font-bold text-ink">찾을 수 없는 주차 가이드입니다</h1>
      <Link to="/guides" className="text-sm font-semibold text-primary underline">
        주차 가이드 목록으로 이동
      </Link>
    </div>
  ),
  component: EditorialGuidePage,
})

function formatShortDate(raw: string): string {
  return raw.match(/^\d{4}-\d{2}-\d{2}/)?.[0] ?? raw
}

function EditorialGuidePage() {
  const { guide, dest, lots, reviews } = Route.useLoaderData()
  const lotMap = new Map<string, DestinationLot>(lots.map((dl) => [dl.lot.id, dl]))
  const comparisonLots = guide.comparisonLotIds
    .map((id) => lotMap.get(id))
    .filter((dl): dl is DestinationLot => Boolean(dl))

  const quick = quickPicks(comparisonLots)

  const relatedGuides = guide.relatedSlugs
    .map((slug) => getEditorialGuide(slug))
    .filter((g): g is EditorialGuide => Boolean(g))

  const canonicalUrl = getGuideCanonicalUrl(guide.slug)
  const articleJsonLd = buildGuideArticleJsonLd(guide, dest.lotCount)
  const faqJsonLd = buildGuideFaqJsonLd(guide)
  const breadcrumbJsonLd = buildGuideBreadcrumbJsonLd(guide)

  return (
    <main className="min-h-screen bg-zinc-100">
      <link rel="canonical" href={canonicalUrl} />
      <script
        type="application/ld+json"
        // biome-ignore lint/security/noDangerouslySetInnerHtml: JSON.stringify output is safe
        dangerouslySetInnerHTML={{ __html: JSON.stringify(articleJsonLd) }}
      />
      <script
        type="application/ld+json"
        // biome-ignore lint/security/noDangerouslySetInnerHtml: JSON.stringify output is safe
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
      />
      <script
        type="application/ld+json"
        // biome-ignore lint/security/noDangerouslySetInnerHtml: JSON.stringify output is safe
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <article className="mx-auto max-w-[680px] py-3 text-[17px] leading-[1.7] break-keep [overflow-wrap:anywhere] md:px-4 md:py-6">
        <div className="flex flex-col divide-y-8 divide-zinc-100 bg-white md:rounded-[10px] [&>*]:px-5 [&>*]:py-8">
          <header className="flex flex-col gap-4 !pt-5">
            <nav
              aria-label="breadcrumb"
              className="flex flex-wrap items-center gap-1 text-[14px] text-muted-foreground"
            >
              <Link
                to="/"
                className="-mx-4 -my-3 inline-flex px-4 py-3 hover:text-ink hover:underline"
              >
                홈
              </Link>
              <ChevronRight aria-hidden="true" className="size-3.5 shrink-0" />
              <Link to="/guides" className="-my-3 inline-flex py-3 hover:text-ink hover:underline">
                주차 가이드
              </Link>
              <ChevronRight aria-hidden="true" className="size-3.5 shrink-0" />
              <span className="font-medium text-ink" aria-current="page">
                {guide.destinationName}
              </span>
            </nav>
            <h1 className="m-0 text-[28px] font-extrabold leading-[1.3] tracking-[-0.03em] text-ink">
              {guide.title}
            </h1>
            <p className="m-0 text-[17px] font-semibold leading-[1.6] text-ink">
              {guide.conclusion}
            </p>
            <GuideQuickPicks
              quick={quick}
              total={comparisonLots.length}
              pickIds={guide.picks.map((p) => p.lotId)}
            />
          </header>

          <GuideSection
            title="어디에 있나"
            sub={`${dest.name} 주변에서 비교한 ${comparisonLots.length}곳`}
          >
            <GuideMap key={dest.id} dest={dest} lots={comparisonLots} />
            <Link
              to="/near/$slug"
              params={{ slug: dest.slug }}
              className="flex min-h-12 items-center justify-center gap-1.5 rounded-[10px] bg-primary px-4 py-3 text-center text-[17px] font-bold leading-[1.4] text-white transition-opacity hover:opacity-90"
            >
              주변 주차장 {dest.lotCount}곳 모두 보기
              <ArrowRight aria-hidden="true" className="size-5 shrink-0" />
            </Link>
          </GuideSection>

          <GuideSection title="상황별 추천">
            <p className="m-0 flex gap-2.5 border-b border-zinc-100 pb-5 text-[17px] leading-[1.6] text-ink">
              <CircleUserRound aria-hidden="true" className="mt-1 size-5 shrink-0 text-primary" />
              <span>
                <strong className="font-bold">초보라면</strong> {guide.beginnerNote}
              </span>
            </p>
            <GuidePickList key={guide.slug} picks={guide.picks} lots={lotMap} />
          </GuideSection>

          <GuideSection title="시간별 요금" sub="1시간 요금이 싼 순서">
            <GuideFeeBars lots={comparisonLots} />
          </GuideSection>

          <GuideSection title="가기 전에 확인하세요">
            <p className="m-0 text-ink-2">{guide.lead}</p>
            <ul className="m-0 flex list-none flex-col gap-6 p-0">
              {guide.checkpoints.map((cp) => (
                <li key={cp.title} className="flex gap-3">
                  <TriangleAlert aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-warn" />
                  <div className="flex min-w-0 flex-col gap-1">
                    <h3 className="m-0 text-[18px] font-bold leading-[1.4] text-ink">{cp.title}</h3>
                    <p className="m-0 text-ink-2">{cp.body}</p>
                  </div>
                </li>
              ))}
            </ul>
          </GuideSection>

          {reviews.length > 0 && (
            <GuideSection title="이용자 후기" sub={`등록된 후기 ${reviews.length}건`}>
              <ul className="m-0 flex list-none flex-col divide-y divide-zinc-100 p-0">
                {reviews.map((review) => (
                  <li key={review.id} className="flex flex-col gap-1 py-4 first:pt-0 last:pb-0">
                    <GuideLotLink id={review.parkingLotId} name={review.lotName} />
                    <p className="m-0 text-ink-2">{review.comment}</p>
                    <p className="m-0 text-[14px] tabular-nums text-muted-foreground">
                      평점 {review.overallScore.toFixed(1)} ·{' '}
                      <time dateTime={formatShortDate(review.createdAt)}>
                        {formatShortDate(review.createdAt)}
                      </time>
                    </p>
                  </li>
                ))}
              </ul>
            </GuideSection>
          )}

          <GuideSection title="자주 묻는 질문">
            <dl className="m-0 flex flex-col divide-y divide-zinc-100">
              {guide.faqs.map((item) => (
                <div key={item.q} className="flex flex-col gap-1.5 py-4 first:pt-0 last:pb-0">
                  <dt className="text-[18px] font-bold leading-[1.4] text-ink">{item.q}</dt>
                  <dd className="m-0 text-ink-2">{item.a}</dd>
                </div>
              ))}
            </dl>
          </GuideSection>

          <GuideSection title="다른 가이드">
            <ul className="m-0 flex list-none flex-col divide-y divide-zinc-100 border-y border-zinc-100 p-0">
              {relatedGuides.map((rel) => (
                <li key={rel.slug}>
                  <Link
                    to="/guides/$slug"
                    params={{ slug: rel.slug }}
                    className="flex min-h-14 items-center justify-between gap-3 py-2 font-semibold text-ink hover:text-primary"
                  >
                    {rel.destinationName} 주차 가이드
                    <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-primary" />
                  </Link>
                </li>
              ))}
              <li>
                <Link
                  to="/guides"
                  className="flex min-h-14 items-center justify-between gap-3 py-2 font-semibold text-primary"
                >
                  가이드 {EDITORIAL_GUIDES.length}편 모두 보기
                  <ChevronRight aria-hidden="true" className="size-5 shrink-0" />
                </Link>
              </li>
            </ul>
            <p className="m-0 text-[14px] text-muted-foreground">
              {guide.updatedAt === guide.publishedAt ? '작성' : '갱신'}{' '}
              <time dateTime={guide.updatedAt}>{formatKoreanDate(guide.updatedAt)}</time>
            </p>
          </GuideSection>
        </div>
      </article>
    </main>
  )
}
