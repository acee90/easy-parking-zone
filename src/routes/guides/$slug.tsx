import { createFileRoute, Link, notFound } from '@tanstack/react-router'
import { ArrowRight, ChevronRight } from 'lucide-react'
import { EstimatedFee } from '@/components/wiki/RelatedParkingLotsSection'
import { SectionShell } from '@/components/wiki/SectionShell'
import {
  EDITORIAL_GUIDES,
  type EditorialGuide,
  getEditorialGuide,
  getGuideCanonicalUrl,
} from '@/lib/editorial-guides'
import {
  buildGuideArticleJsonLd,
  buildGuideBreadcrumbJsonLd,
  buildGuideFaqJsonLd,
} from '@/lib/guide-jsonld'
import { getGuideOgImageUrl, guideOgImagePath } from '@/lib/og-image'
import { SITE_SEO_NAME } from '@/lib/site'
import { makeParkingSlug } from '@/lib/slug'
import { estimateLotFee, getVerifiedParkingGuide } from '@/lib/verified-parking-guides'
import { fetchEditorialGuideData } from '@/server/guides'
import type { DestinationLot } from '@/types/parking'

export const Route = createFileRoute('/guides/$slug')({
  loader: async ({ params }) => {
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

function getSourceLabel(lotId: string, reviewCount: number): string {
  if (getVerifiedParkingGuide(lotId)) return '공식 안내'
  if (reviewCount > 0) return '공공데이터 · 후기'
  return '공공데이터'
}

function SourceCell({ lotId, reviewCount }: { lotId: string; reviewCount: number }) {
  const verified = getVerifiedParkingGuide(lotId)
  if (verified) {
    return (
      <span className="inline-flex flex-col text-xs leading-snug">
        <a
          href={verified.source.url}
          className="font-semibold text-primary hover:underline"
          rel="noopener noreferrer"
        >
          공식 안내
        </a>
        <time dateTime={verified.checkedAt} className="text-[11px] text-muted-foreground">
          {verified.checkedAt} 확인
        </time>
      </span>
    )
  }
  return <span className="text-xs text-muted-foreground">{getSourceLabel(lotId, reviewCount)}</span>
}

function EditorialGuidePage() {
  const { guide, dest, lots, reviews } = Route.useLoaderData()
  const lotMap = new Map<string, DestinationLot>(lots.map((dl) => [dl.lot.id, dl]))
  const comparisonLots = guide.comparisonLotIds
    .map((id) => lotMap.get(id))
    .filter((dl): dl is DestinationLot => Boolean(dl))

  const paidFees1h = comparisonLots
    .map((dl) => estimateLotFee(dl.lot, 60))
    .filter((fee): fee is number => fee !== null && fee > 0)
  const lowestPaid1h = paidFees1h.length > 0 ? Math.min(...paidFees1h) : null
  const nearest = lots[0]

  const relatedGuides = guide.relatedSlugs
    .map((slug) => getEditorialGuide(slug))
    .filter((g): g is EditorialGuide => Boolean(g))

  const canonicalUrl = getGuideCanonicalUrl(guide.slug)
  const articleJsonLd = buildGuideArticleJsonLd(guide, dest.lotCount)
  const faqJsonLd = buildGuideFaqJsonLd(guide)
  const breadcrumbJsonLd = buildGuideBreadcrumbJsonLd(guide)

  const tiles: { label: string; value: string; sub?: string }[] = [
    { label: '반경 1km 주차장', value: `${dest.lotCount}곳` },
    { label: '비교 선정', value: `${comparisonLots.length}곳` },
    {
      label: '확인 최저 1시간',
      value: lowestPaid1h !== null ? `${lowestPaid1h.toLocaleString('ko-KR')}원` : '—',
      sub: lowestPaid1h !== null ? '유료 계산 가능 기준' : '요금 정보 확인 필요',
    },
  ]
  if (nearest) {
    tiles.push({
      label: '가장 가까운 곳',
      value: `${nearest.distanceM}m`,
      sub: `${nearest.lot.name} · 직선거리`,
    })
  }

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
      <article className="mx-auto max-w-[900px] px-4 py-5 text-[15px] leading-[1.65] md:px-5 md:py-6">
        <div className="flex flex-col divide-y divide-zinc-100 rounded-[10px] bg-white [&>*]:px-4 [&>*]:py-5 md:[&>*]:px-6">
          <header className="flex flex-col gap-4">
            <nav
              aria-label="breadcrumb"
              className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground"
            >
              <Link to="/" className="transition-colors hover:text-ink hover:underline">
                홈
              </Link>
              <ChevronRight className="size-3 shrink-0" />
              <Link to="/guides" className="transition-colors hover:text-ink hover:underline">
                주차 가이드
              </Link>
              <ChevronRight className="size-3 shrink-0" />
              <span className="font-medium text-ink">{guide.destinationName}</span>
            </nav>

            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center gap-2 text-[11.5px] font-semibold text-muted-foreground">
                <span>{guide.region}</span>
                <span aria-hidden="true">·</span>
                <span>
                  작성 <time dateTime={guide.publishedAt}>{guide.publishedAt}</time>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  갱신 <time dateTime={guide.updatedAt}>{guide.updatedAt}</time>
                </span>
              </div>
              <h1 className="m-0 text-[25px] font-extrabold leading-[1.25] tracking-[-0.02em] text-ink">
                {guide.title}
              </h1>
              <p className="m-0 text-[15px] leading-[1.65] text-ink-2">{guide.lead}</p>
            </div>

            <dl className="m-0 grid grid-cols-2 gap-y-4 sm:grid-cols-4 sm:divide-x sm:divide-zinc-100">
              {tiles.map((t) => (
                <div key={t.label} className="flex flex-col gap-0.5 sm:px-4 sm:first:pl-0">
                  <dt className="text-[10.5px] font-semibold text-muted-foreground">{t.label}</dt>
                  <dd className="m-0 text-[20px] font-extrabold tabular-nums text-ink">
                    {t.value}
                  </dd>
                  {t.sub && <dd className="m-0 text-[11px] text-faint">{t.sub}</dd>}
                </div>
              ))}
            </dl>
          </header>

          <figure className="m-0 flex flex-col gap-2">
            <img
              src={guideOgImagePath(guide.slug)}
              alt={`${guide.destinationName} 주변 주차장 분포 및 요금 요약`}
              width={1200}
              height={630}
              loading="eager"
              decoding="async"
              className="h-auto w-full rounded-[8px] border border-zinc-100"
            />
            <figcaption className="text-center text-[11.5px] text-faint">
              {guide.destinationName} 반경 1km 내 주차장 분포와 주요 요금 요약 카드
            </figcaption>
          </figure>

          <SectionShell title="상황별 추천 주차장" sub={`${guide.picks.length}곳 선정`}>
            <ul className="m-0 flex list-none flex-col divide-y divide-zinc-100 p-0">
              {guide.picks.map((pick) => {
                const entry = lotMap.get(pick.lotId)
                const lot = entry?.lot
                const fee1h = lot ? estimateLotFee(lot, 60) : null
                const reviewCount = lot?.difficulty.reviewCount ?? 0
                return (
                  <li key={pick.lotId} className="flex flex-col gap-2 py-4 first:pt-0 last:pb-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-block rounded-md bg-zinc-100 px-2 py-0.5 text-[11px] font-semibold text-ink">
                        {pick.badge}
                      </span>
                      <Link
                        to="/wiki/$slug"
                        params={{ slug: makeParkingSlug(lot?.name ?? pick.lotName, pick.lotId) }}
                        className="text-[16px] font-bold text-ink hover:text-primary hover:underline"
                      >
                        {lot?.name ?? pick.lotName}
                      </Link>
                    </div>

                    {entry && lot && (
                      <p className="m-0 flex flex-wrap gap-x-2 gap-y-0.5 text-[12.5px] tabular-nums text-muted-foreground">
                        <span>
                          직선 {entry.distanceM}m · 도보 약 {entry.walkMinutes}분
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          1시간{' '}
                          {fee1h === null
                            ? '요금 정보 없음'
                            : fee1h === 0
                              ? '0원'
                              : `${fee1h.toLocaleString('ko-KR')}원`}
                        </span>
                        {lot.totalSpaces > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{lot.totalSpaces.toLocaleString('ko-KR')}면</span>
                          </>
                        )}
                        {lot.type && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{lot.type}</span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span>{getSourceLabel(lot.id, reviewCount)}</span>
                      </p>
                    )}

                    <p className="m-0 text-[14.5px] leading-[1.65] text-ink">{pick.reason}</p>
                    {pick.caution && (
                      <p className="m-0 text-[13.5px] leading-[1.6] text-ink-2">
                        <span className="mr-1.5 font-bold text-amber-700">주의</span>
                        {pick.caution}
                      </p>
                    )}
                  </li>
                )
              })}
            </ul>
          </SectionShell>

          <SectionShell
            title="시간대별 예상 요금 비교"
            sub={`할인 전 기준 · ${comparisonLots.length}곳`}
          >
            {/* 데스크톱: 시맨틱 테이블 */}
            <div className="hidden md:block">
              <table className="w-full border-collapse text-sm">
                <caption className="sr-only">
                  {guide.destinationName} 주요 주차장 시간대별 예상 요금 비교표
                </caption>
                <thead>
                  <tr className="border-b border-zinc-100 text-left text-[11.5px] font-semibold text-muted-foreground">
                    <th scope="col" className="py-2 pr-3 font-semibold">
                      주차장
                    </th>
                    <th scope="col" className="py-2 pr-3 font-semibold">
                      도보(직선)
                    </th>
                    <th scope="col" className="py-2 pr-3 font-semibold">
                      1시간
                    </th>
                    <th scope="col" className="py-2 pr-3 font-semibold">
                      2시간
                    </th>
                    <th scope="col" className="py-2 pr-3 font-semibold">
                      4시간
                    </th>
                    <th scope="col" className="py-2 font-semibold">
                      출처
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {comparisonLots.map((dl) => (
                    <tr key={dl.lot.id}>
                      <td className="py-3 pr-3">
                        <Link
                          to="/wiki/$slug"
                          params={{ slug: makeParkingSlug(dl.lot.name, dl.lot.id) }}
                          className="font-semibold text-ink hover:text-primary hover:underline"
                        >
                          {dl.lot.name}
                        </Link>
                      </td>
                      <td className="py-3 pr-3 tabular-nums text-muted-foreground">
                        {dl.distanceM}m · {dl.walkMinutes}분
                      </td>
                      <td className="py-3 pr-3 tabular-nums">
                        <EstimatedFee lot={dl.lot} minutes={60} />
                      </td>
                      <td className="py-3 pr-3 tabular-nums">
                        <EstimatedFee lot={dl.lot} minutes={120} />
                      </td>
                      <td className="py-3 pr-3 tabular-nums">
                        <EstimatedFee lot={dl.lot} minutes={240} />
                      </td>
                      <td className="py-3">
                        <SourceCell lotId={dl.lot.id} reviewCount={dl.lot.difficulty.reviewCount} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* 모바일: 세로 스택 카드 */}
            <ul className="m-0 flex list-none flex-col divide-y divide-zinc-100 p-0 md:hidden">
              {comparisonLots.map((dl) => (
                <li key={dl.lot.id} className="flex flex-col gap-1.5 py-3 first:pt-0 last:pb-0">
                  <div className="flex items-baseline justify-between gap-2">
                    <Link
                      to="/wiki/$slug"
                      params={{ slug: makeParkingSlug(dl.lot.name, dl.lot.id) }}
                      className="min-w-0 truncate text-[15px] font-bold text-ink hover:text-primary hover:underline"
                    >
                      {dl.lot.name}
                    </Link>
                    <span className="shrink-0 text-[12px] tabular-nums text-muted-foreground">
                      {dl.distanceM}m · {dl.walkMinutes}분
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[13px] tabular-nums text-ink">
                    <span>
                      1시간 <EstimatedFee lot={dl.lot} minutes={60} />
                    </span>
                    <span>
                      2시간 <EstimatedFee lot={dl.lot} minutes={120} />
                    </span>
                    <span>
                      4시간 <EstimatedFee lot={dl.lot} minutes={240} />
                    </span>
                  </div>
                  <div>
                    <SourceCell lotId={dl.lot.id} reviewCount={dl.lot.difficulty.reviewCount} />
                  </div>
                </li>
              ))}
            </ul>

            <p className="mt-3 mb-0 text-[11.5px] leading-relaxed text-faint">
              요금은 구매·영화·공영 감면 할인 전 예상 금액이며, 추가 단위요금이 누락되었거나 무료
              플래그와 요금표가 충돌하는 경우 —로 비워 두었습니다. 거리는 직선거리 기준이며,
              공공데이터에 무료로 표기된 민간 건물·시장 주차장은 방문 전 실제 개방 조건을
              확인하세요.
            </p>
          </SectionShell>

          <SectionShell title="방문 전 꼭 확인할 3가지">
            <ol className="m-0 flex list-none flex-col divide-y divide-zinc-100 p-0">
              {guide.checkpoints.map((cp, index) => (
                <li key={cp.title} className="flex flex-col gap-1 py-3.5 first:pt-0 last:pb-0">
                  <h3 className="m-0 text-[15px] font-bold text-ink">
                    <span className="mr-1.5 tabular-nums text-primary">{index + 1}.</span>
                    {cp.title}
                  </h3>
                  <p className="m-0 text-[14.5px] leading-[1.65] text-ink-2">{cp.body}</p>
                </li>
              ))}
            </ol>
          </SectionShell>

          {reviews.length > 0 && (
            <SectionShell title="이용자 후기에서 확인한 점" sub={`등록 후기 ${reviews.length}건`}>
              <ul className="m-0 flex list-none flex-col divide-y divide-zinc-100 p-0">
                {reviews.map((review) => (
                  <li key={review.id} className="flex flex-col gap-1 py-3.5 first:pt-0 last:pb-0">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <Link
                        to="/wiki/$slug"
                        params={{ slug: makeParkingSlug(review.lotName, review.parkingLotId) }}
                        className="text-[14.5px] font-bold text-ink hover:text-primary hover:underline"
                      >
                        {review.lotName}
                      </Link>
                      <span className="text-xs tabular-nums text-muted-foreground">
                        평점 {review.overallScore.toFixed(1)} ·{' '}
                        <time dateTime={formatShortDate(review.createdAt)}>
                          {formatShortDate(review.createdAt)}
                        </time>
                      </span>
                    </div>
                    <p className="m-0 text-[14px] leading-[1.65] text-ink-2">{review.comment}</p>
                  </li>
                ))}
              </ul>
            </SectionShell>
          )}

          <SectionShell title="자주 묻는 질문" sub={`${guide.faqs.length}문항`}>
            <dl className="m-0 flex flex-col divide-y divide-zinc-100">
              {guide.faqs.map((item) => (
                <div key={item.q} className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0">
                  <dt className="text-[14.5px] font-bold text-ink">{item.q}</dt>
                  <dd className="m-0 text-[14px] leading-[1.65] text-ink-2">{item.a}</dd>
                </div>
              ))}
            </dl>
          </SectionShell>

          <SectionShell title="더 살펴보기">
            <div className="flex flex-col gap-4">
              <Link
                to="/near/$slug"
                params={{ slug: dest.slug }}
                className="inline-flex w-fit items-center gap-1.5 text-[15px] font-bold text-primary hover:underline"
              >
                {dest.name} 반경 1km 전체 주차장 {dest.lotCount}곳 비교 보기
                <ArrowRight className="size-4" />
              </Link>

              {relatedGuides.length > 0 && (
                <div className="flex flex-col gap-2">
                  <p className="m-0 text-xs font-semibold text-muted-foreground">
                    관련 주차 가이드
                  </p>
                  <ul className="m-0 flex list-none flex-wrap gap-x-5 gap-y-2 p-0">
                    {relatedGuides.map((rel) => (
                      <li key={rel.slug}>
                        <Link
                          to="/guides/$slug"
                          params={{ slug: rel.slug }}
                          className="inline-block py-1 text-sm font-semibold text-ink hover:text-primary hover:underline"
                        >
                          {rel.destinationName} 주차 가이드
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div>
                <Link
                  to="/guides"
                  className="text-sm font-semibold text-muted-foreground hover:text-primary hover:underline"
                >
                  전체 주차 가이드 {EDITORIAL_GUIDES.length}편 보기
                </Link>
              </div>
            </div>
          </SectionShell>
        </div>
      </article>
    </main>
  )
}
