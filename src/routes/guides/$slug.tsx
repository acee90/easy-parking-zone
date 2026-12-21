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
        { property: 'og:site_name', content: '쉽주' },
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
      <span className="inline-flex flex-col text-[13px] leading-snug">
        <a
          href={verified.source.url}
          className="font-semibold text-primary hover:underline"
          rel="noopener noreferrer"
        >
          공식 안내
        </a>
        <time dateTime={verified.checkedAt} className="text-[12px] text-muted-foreground">
          {verified.checkedAt} 확인
        </time>
      </span>
    )
  }
  return (
    <span className="text-[13px] text-muted-foreground">{getSourceLabel(lotId, reviewCount)}</span>
  )
}

function CheapestBadge() {
  return (
    <span className="ml-1.5 inline-block rounded bg-good-tint px-1.5 py-px align-[1px] text-[11.5px] font-bold text-good">
      1시간 최저
    </span>
  )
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
  const cheapestLotId =
    lowestPaid1h === null
      ? null
      : (comparisonLots.find((dl) => estimateLotFee(dl.lot, 60) === lowestPaid1h)?.lot.id ?? null)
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
      label: '가장 가까운 곳 (직선)',
      value: `${nearest.distanceM}m`,
      sub: nearest.lot.name,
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
      <article className="mx-auto max-w-[900px] px-4 py-5 text-[15px] leading-[1.7] break-keep [overflow-wrap:anywhere] md:px-5 md:py-6">
        <div className="flex flex-col divide-y divide-zinc-100 rounded-[10px] bg-white [&>*]:px-4 [&>*]:py-7 md:[&>*]:px-8 md:[&>*]:py-8 [&_h2]:text-[19px] md:[&_h2]:text-[20px]">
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
              <div className="flex flex-wrap items-center gap-2 text-[12.5px] font-semibold text-muted-foreground">
                <span className="rounded bg-accent-tint px-1.5 py-0.5 text-accent-ink">
                  {guide.region}
                </span>
                <span aria-hidden="true">·</span>
                {guide.updatedAt === guide.publishedAt ? (
                  <span>
                    작성 <time dateTime={guide.publishedAt}>{guide.publishedAt}</time>
                  </span>
                ) : (
                  <span>
                    갱신 <time dateTime={guide.updatedAt}>{guide.updatedAt}</time>
                  </span>
                )}
              </div>
              <h1 className="m-0 text-[24px] font-extrabold leading-[1.3] tracking-[-0.02em] text-ink md:text-[28px]">
                {guide.title}
              </h1>
              <p className="m-0 max-w-[680px] rounded-[8px] border-l-[3px] border-primary bg-zinc-50 px-4 py-3 text-[15.5px] leading-[1.75] text-ink">
                {guide.lead}
              </p>
            </div>

            <dl className="m-0 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {tiles.map((t) => (
                <div
                  key={t.label}
                  className="flex min-w-0 flex-col gap-0.5 rounded-[8px] border border-zinc-200 px-3.5 py-3"
                >
                  <dt className="text-[12px] font-semibold text-muted-foreground">{t.label}</dt>
                  <dd className="m-0 text-[21px] font-extrabold leading-tight tabular-nums text-ink">
                    {t.value}
                  </dd>
                  {t.sub && (
                    <dd className="m-0 truncate text-[12px] text-muted-foreground" title={t.sub}>
                      {t.sub}
                    </dd>
                  )}
                </div>
              ))}
            </dl>
          </header>

          <figure className="m-0 hidden flex-col gap-2 md:flex">
            <img
              src={guideOgImagePath(guide.slug)}
              alt={`${guide.destinationName} 주변 주차장 분포 및 요금 요약`}
              width={1200}
              height={630}
              loading="eager"
              decoding="async"
              className="h-auto w-full rounded-[8px] border border-zinc-100"
            />
            <figcaption className="text-center text-[12.5px] text-muted-foreground">
              {guide.destinationName} 반경 1km 내 주차장 분포와 주요 요금 요약 카드
            </figcaption>
          </figure>

          <SectionShell title="상황별 추천 주차장" sub={`${guide.picks.length}곳 선정`}>
            <ol className="m-0 flex list-none flex-col gap-3 p-0">
              {guide.picks.map((pick, index) => {
                const entry = lotMap.get(pick.lotId)
                const lot = entry?.lot
                const fee1h = lot ? estimateLotFee(lot, 60) : null
                const reviewCount = lot?.difficulty.reviewCount ?? 0
                const facts: { label: string; value: string }[] = []
                if (entry && lot) {
                  facts.push({
                    label: '도보',
                    value: `약 ${entry.walkMinutes}분 (${entry.distanceM}m)`,
                  })
                  facts.push({
                    label: '1시간',
                    value:
                      fee1h === null
                        ? '정보 없음'
                        : fee1h === 0
                          ? '0원'
                          : `${fee1h.toLocaleString('ko-KR')}원`,
                  })
                  if (lot.totalSpaces > 0)
                    facts.push({
                      label: '규모',
                      value: `${lot.totalSpaces.toLocaleString('ko-KR')}면`,
                    })
                  if (lot.type) facts.push({ label: '유형', value: lot.type })
                  facts.push({ label: '출처', value: getSourceLabel(lot.id, reviewCount) })
                }
                return (
                  <li
                    key={pick.lotId}
                    className="flex flex-col gap-3 rounded-[10px] border border-zinc-200 p-4 md:p-5"
                  >
                    <div className="flex flex-col gap-1.5">
                      <span className="inline-flex w-fit items-center gap-1.5 rounded-md bg-accent-tint px-2 py-0.5 text-[12.5px] font-bold text-accent-ink">
                        <span className="tabular-nums">{index + 1}</span>
                        <span aria-hidden="true">·</span>
                        {pick.badge}
                      </span>
                      <h3 className="m-0 text-[17px] font-bold leading-snug">
                        <Link
                          to="/wiki/$slug"
                          params={{ slug: makeParkingSlug(lot?.name ?? pick.lotName, pick.lotId) }}
                          className="text-ink hover:text-primary hover:underline"
                        >
                          {lot?.name ?? pick.lotName}
                        </Link>
                      </h3>
                    </div>

                    {facts.length > 0 && (
                      <dl className="m-0 grid grid-cols-2 gap-x-4 gap-y-1.5 text-[13.5px] sm:grid-cols-3 md:flex md:flex-wrap md:gap-x-6">
                        {facts.map((f) => (
                          <div key={f.label} className="flex min-w-0 gap-1.5">
                            <dt className="shrink-0 text-muted-foreground">{f.label}</dt>
                            <dd className="m-0 min-w-0 font-semibold tabular-nums text-ink">
                              {f.value}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    )}

                    <p className="m-0 max-w-[680px] text-[15px] leading-[1.75] text-ink-2">
                      {pick.reason}
                    </p>
                    {pick.caution && (
                      <p className="m-0 flex gap-2 rounded-[8px] bg-warn-tint px-3 py-2.5 text-[14px] leading-[1.65] text-ink">
                        <span className="shrink-0 font-bold text-warn">주의</span>
                        <span>{pick.caution}</span>
                      </p>
                    )}
                  </li>
                )
              })}
            </ol>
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
                  <tr className="border-b border-zinc-200 text-left text-[12.5px] font-semibold text-muted-foreground">
                    <th scope="col" className="py-2 pr-3 font-semibold">
                      주차장
                    </th>
                    <th scope="col" className="py-2 pr-3 font-semibold">
                      도보(직선)
                    </th>
                    <th scope="col" className="py-2 pr-4 text-right font-semibold">
                      1시간
                    </th>
                    <th scope="col" className="py-2 pr-4 text-right font-semibold">
                      2시간
                    </th>
                    <th scope="col" className="py-2 pr-4 text-right font-semibold">
                      4시간
                    </th>
                    <th scope="col" className="py-2 pl-2 font-semibold">
                      출처
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {comparisonLots.map((dl) => (
                    <tr
                      key={dl.lot.id}
                      className={dl.lot.id === cheapestLotId ? 'bg-good-tint/60' : undefined}
                    >
                      <td className="py-3 pr-3 pl-2">
                        <Link
                          to="/wiki/$slug"
                          params={{ slug: makeParkingSlug(dl.lot.name, dl.lot.id) }}
                          className="font-semibold text-ink hover:text-primary hover:underline"
                        >
                          {dl.lot.name}
                        </Link>
                        {dl.lot.id === cheapestLotId && <CheapestBadge />}
                      </td>
                      <td className="whitespace-nowrap py-3 pr-3 tabular-nums text-muted-foreground">
                        {dl.distanceM}m · {dl.walkMinutes}분
                      </td>
                      <td className="whitespace-nowrap py-3 pr-4 text-right tabular-nums">
                        <EstimatedFee lot={dl.lot} minutes={60} />
                      </td>
                      <td className="whitespace-nowrap py-3 pr-4 text-right tabular-nums">
                        <EstimatedFee lot={dl.lot} minutes={120} />
                      </td>
                      <td className="whitespace-nowrap py-3 pr-4 text-right tabular-nums">
                        <EstimatedFee lot={dl.lot} minutes={240} />
                      </td>
                      <td className="py-3 pl-2">
                        <SourceCell lotId={dl.lot.id} reviewCount={dl.lot.difficulty.reviewCount} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* 모바일: 세로 스택 카드 */}
            <ul className="m-0 flex list-none flex-col gap-2.5 p-0 md:hidden">
              {comparisonLots.map((dl) => {
                const cheapest = dl.lot.id === cheapestLotId
                return (
                  <li
                    key={dl.lot.id}
                    className={`flex flex-col gap-2.5 rounded-[10px] border p-3.5 ${cheapest ? 'border-good/40 bg-good-tint/50' : 'border-zinc-200'}`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <Link
                          to="/wiki/$slug"
                          params={{ slug: makeParkingSlug(dl.lot.name, dl.lot.id) }}
                          className="text-[15.5px] font-bold leading-snug text-ink hover:text-primary hover:underline"
                        >
                          {dl.lot.name}
                        </Link>
                        {cheapest && <CheapestBadge />}
                      </div>
                      <span className="shrink-0 pt-0.5 text-[13px] tabular-nums text-muted-foreground">
                        도보 {dl.walkMinutes}분 · {dl.distanceM}m
                      </span>
                    </div>
                    <dl className="m-0 grid grid-cols-3 overflow-hidden rounded-[8px] border border-zinc-200 bg-white text-center">
                      {[60, 120, 240].map((minutes) => (
                        <div
                          key={minutes}
                          className="flex flex-col gap-0.5 border-l border-zinc-200 py-2 first:border-l-0"
                        >
                          <dt className="text-[12px] text-muted-foreground">{minutes / 60}시간</dt>
                          <dd className="m-0 text-[15px] tabular-nums text-ink">
                            <EstimatedFee lot={dl.lot} minutes={minutes} />
                          </dd>
                        </div>
                      ))}
                    </dl>
                    <div className="flex items-center gap-1.5 text-[12.5px] text-muted-foreground">
                      <span>출처</span>
                      <SourceCell lotId={dl.lot.id} reviewCount={dl.lot.difficulty.reviewCount} />
                    </div>
                  </li>
                )
              })}
            </ul>

            <p className="mt-4 mb-0 max-w-[680px] rounded-[8px] bg-zinc-50 px-3.5 py-3 text-[13px] leading-[1.7] text-muted-foreground">
              요금은 구매·영화·공영 감면 할인 전 예상 금액이며, 추가 단위요금이 누락되었거나 무료
              플래그와 요금표가 충돌하는 경우 —로 비워 두었습니다. 거리는 직선거리 기준이며,
              공공데이터에 무료로 표기된 민간 건물·시장 주차장은 방문 전 실제 개방 조건을
              확인하세요.
            </p>
          </SectionShell>

          <SectionShell title="방문 전 꼭 확인할 3가지">
            <ol className="m-0 flex list-none flex-col gap-5 p-0">
              {guide.checkpoints.map((cp, index) => (
                <li key={cp.title} className="flex gap-3">
                  <span
                    aria-hidden="true"
                    className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary text-[13.5px] font-bold tabular-nums text-white"
                  >
                    {index + 1}
                  </span>
                  <div className="flex min-w-0 flex-col gap-1">
                    <h3 className="m-0 pt-0.5 text-[16px] font-bold leading-snug text-ink">
                      {cp.title}
                    </h3>
                    <p className="m-0 max-w-[680px] text-[15px] leading-[1.75] text-ink-2">
                      {cp.body}
                    </p>
                  </div>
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
                        className="text-[15px] font-bold text-ink hover:text-primary hover:underline"
                      >
                        {review.lotName}
                      </Link>
                      <span className="text-[13px] tabular-nums text-muted-foreground">
                        평점 {review.overallScore.toFixed(1)} ·{' '}
                        <time dateTime={formatShortDate(review.createdAt)}>
                          {formatShortDate(review.createdAt)}
                        </time>
                      </span>
                    </div>
                    <p className="m-0 max-w-[680px] text-[15px] leading-[1.75] text-ink-2">
                      {review.comment}
                    </p>
                  </li>
                ))}
              </ul>
            </SectionShell>
          )}

          <SectionShell title="자주 묻는 질문" sub={`${guide.faqs.length}문항`}>
            <dl className="m-0 flex flex-col divide-y divide-zinc-200 border-y border-zinc-200">
              {guide.faqs.map((item) => (
                <div key={item.q} className="flex flex-col gap-1.5 py-4">
                  <dt className="flex gap-2 text-[15.5px] font-bold leading-snug text-ink">
                    <span aria-hidden="true" className="shrink-0 text-primary">
                      Q
                    </span>
                    {item.q}
                  </dt>
                  <dd className="m-0 flex max-w-[700px] gap-2 text-[15px] leading-[1.75] text-ink-2">
                    <span aria-hidden="true" className="shrink-0 font-bold text-muted-foreground">
                      A
                    </span>
                    <span>{item.a}</span>
                  </dd>
                </div>
              ))}
            </dl>
          </SectionShell>

          <SectionShell title="더 살펴보기">
            <div className="flex flex-col gap-4">
              <Link
                to="/near/$slug"
                params={{ slug: dest.slug }}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-[10px] bg-primary px-4 py-3 text-center text-[15px] font-bold text-white transition-opacity hover:opacity-90 sm:w-fit"
              >
                {dest.name} 반경 1km 전체 주차장 {dest.lotCount}곳 비교 보기
                <ArrowRight className="size-4" />
              </Link>

              {relatedGuides.length > 0 && (
                <div className="flex flex-col gap-2">
                  <p className="m-0 text-[13px] font-semibold text-ink-2">관련 주차 가이드</p>
                  <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
                    {relatedGuides.map((rel) => (
                      <li key={rel.slug}>
                        <Link
                          to="/guides/$slug"
                          params={{ slug: rel.slug }}
                          className="inline-block rounded-full border border-zinc-200 px-3.5 py-1.5 text-[14px] font-semibold text-ink transition-colors hover:border-primary hover:text-primary"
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
                  className="inline-flex items-center gap-1 text-[14px] font-semibold text-primary underline-offset-2 hover:underline"
                >
                  전체 주차 가이드 {EDITORIAL_GUIDES.length}편 보기
                  <ChevronRight className="size-4" />
                </Link>
              </div>
            </div>
          </SectionShell>
        </div>
      </article>
    </main>
  )
}
