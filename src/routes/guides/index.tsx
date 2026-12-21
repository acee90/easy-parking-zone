import { createFileRoute, Link } from '@tanstack/react-router'
import { ArrowUp, ChevronRight, Search } from 'lucide-react'
import { useId, useState } from 'react'
import { formatKoreanDate, GuideRow } from '@/components/guides/GuideRow'
import {
  EDITORIAL_GUIDES,
  type EditorialGuide,
  GUIDE_AREAS,
  GUIDE_INDEX_LASTMOD,
} from '@/lib/editorial-guides'
import { buildGuideIndexJsonLd } from '@/lib/guide-jsonld'

const CANONICAL = 'https://easy-parking.xyz/guides'
const TITLE = '핵심 목적지 주차 가이드 (2026) | 쉬운주차장'
const DESCRIPTION =
  '성수역·강남역·홍대입구역·여의도역·판교역·대전역·부산역 등 주요 목적지 주차장의 1·2·4시간 예상 요금, 공식 할인 조건, 진입 주의사항을 비교합니다.'

const byName = (a: EditorialGuide, b: EditorialGuide) =>
  a.destinationName.localeCompare(b.destinationName, 'ko')

function normalize(text: string): string {
  return text.replace(/\s+/g, '').toLowerCase()
}

/** 목적지명·주제·요약·초보 참고·추천 주차장 이름에서 찾는다. '성수'만 쳐도 '성수역'이 걸린다 */
function matchesQuery(guide: EditorialGuide, query: string): boolean {
  const q = normalize(query)
  if (!q) return true
  return [
    guide.destinationName,
    guide.topic,
    guide.region,
    guide.title,
    guide.summary,
    guide.beginnerNote,
    ...guide.picks.map((pick) => pick.lotName),
  ].some((t) => normalize(t).includes(q))
}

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
      { property: 'og:site_name', content: '쉬운주차장' },
      { name: 'twitter:card', content: 'summary_large_image' },
      { name: 'twitter:title', content: TITLE },
      { name: 'twitter:description', content: DESCRIPTION },
      { name: 'twitter:image', content: 'https://easy-parking.xyz/og-image.png' },
    ],
  }),
  component: GuidesIndexPage,
})

function NearFallbackLink() {
  return (
    <Link
      to="/near"
      className="group flex min-h-12 items-center justify-between gap-3 border-y border-zinc-100 py-3 text-[15px] font-semibold text-ink transition-colors hover:text-primary"
    >
      <span>
        목록에 없는 역·상권은 <span className="text-primary">전국 목적지별 주차장 찾기</span>
      </span>
      <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-primary" />
    </Link>
  )
}

function GuidesIndexPage() {
  const jsonLd = buildGuideIndexJsonLd(EDITORIAL_GUIDES)
  const [query, setQuery] = useState('')
  const inputId = useId()
  const trimmed = query.trim()

  const groups = GUIDE_AREAS.map((area, index) => ({
    area,
    id: `area-${index + 1}`,
    guides: EDITORIAL_GUIDES.filter((g) => g.area === area && matchesQuery(g, trimmed)).sort(
      byName,
    ),
  })).filter((g) => g.guides.length > 0)
  const matchCount = groups.reduce((sum, g) => sum + g.guides.length, 0)

  return (
    <main className="min-h-screen bg-zinc-100 px-4 py-6 md:py-10">
      <link rel="canonical" href={CANONICAL} />
      <script
        type="application/ld+json"
        // biome-ignore lint/security/noDangerouslySetInnerHtml: JSON.stringify output is safe
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <div
        id="guides-top"
        className="mx-auto max-w-[900px] rounded-[10px] bg-white break-keep [overflow-wrap:anywhere]"
      >
        <header className="flex flex-col gap-5 px-5 pt-6 pb-5 md:px-8 md:pt-8">
          <nav
            aria-label="breadcrumb"
            className="flex items-center gap-1 text-[13px] text-muted-foreground"
          >
            <Link
              to="/"
              className="-my-3 -ml-1 inline-flex items-center px-1 py-3 hover:text-ink hover:underline"
            >
              홈
            </Link>
            <ChevronRight aria-hidden="true" className="size-3.5" />
            <span className="font-medium text-ink" aria-current="page">
              주차 가이드
            </span>
          </nav>

          <div className="flex flex-col gap-2.5">
            <h1 className="m-0 text-[26px] font-extrabold leading-tight tracking-[-0.02em] text-ink md:text-[30px]">
              핵심 목적지 주차 가이드
            </h1>
            <p className="m-0 text-[13px] text-muted-foreground">
              {EDITORIAL_GUIDES.length}편 ·{' '}
              <time dateTime={GUIDE_INDEX_LASTMOD}>{formatKoreanDate(GUIDE_INDEX_LASTMOD)}</time>{' '}
              갱신
            </p>
            <p className="m-0 max-w-[680px] text-[15.5px] leading-[1.7] text-ink-2">
              자주 찾는 역·상권 {EDITORIAL_GUIDES.length}곳마다 짧은 용무·장시간·큰 차량처럼
              상황별로 주차장을 골라, 공식 안내·공공데이터·이용자 후기의 출처를 구분해 1·2·4시간
              예상 요금과 진입 주의사항을 정리했습니다. 운전이 아직 서툴다면 각 가이드의{' '}
              <strong className="font-semibold text-ink">초보 참고</strong>부터 확인하세요.
            </p>
          </div>

          <div className="flex flex-col gap-2">
            <label htmlFor={inputId} className="text-[13px] font-semibold text-ink">
              역·상권 이름으로 찾기
            </label>
            <div className="relative">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
              />
              <input
                id={inputId}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="예: 잠실, 백화점, 공연"
                autoComplete="off"
                enterKeyHint="search"
                aria-controls="guide-results"
                className="h-12 w-full rounded-[10px] bg-zinc-100 pr-4 pl-10 text-[16px] text-ink placeholder:text-muted-foreground"
              />
            </div>
            <NearFallbackLink />
          </div>
        </header>

        {groups.length > 0 && (
          <nav
            aria-label="지역 바로가기"
            className="sticky top-0 z-10 flex overflow-x-auto border-y border-zinc-100 bg-white px-3.5 md:px-6"
          >
            {groups.map(({ id, area, guides }) => (
              <a
                key={id}
                href={`#${id}`}
                className="inline-flex min-h-11 shrink-0 items-center rounded-md px-1.5 text-[14px] font-semibold whitespace-nowrap text-ink-2 hover:text-primary md:px-2.5"
              >
                {area.replace(/^서울 /, '')}
                <span className="ml-1 font-normal tabular-nums text-muted-foreground">
                  {guides.length}
                </span>
              </a>
            ))}
          </nav>
        )}

        <div id="guide-results" aria-live="polite" className="divide-y divide-zinc-100">
          {trimmed && matchCount > 0 && (
            <p className="m-0 px-5 pt-5 text-[13px] text-muted-foreground md:px-8">
              ‘{trimmed}’ 검색 결과 {matchCount}편
            </p>
          )}

          {groups.map(({ id, area, guides }) => (
            <section
              key={id}
              id={id}
              aria-labelledby={`${id}-title`}
              className="scroll-mt-12 px-5 pt-7 pb-3 md:px-8"
            >
              <h2 id={`${id}-title`} className="m-0 text-[19px] font-extrabold text-ink">
                {area}{' '}
                <span className="text-[14px] font-normal tabular-nums text-muted-foreground">
                  {guides.length}편
                </span>
              </h2>
              <ul className="m-0 mt-1 list-none divide-y divide-zinc-100 p-0">
                {guides.map((guide) => (
                  <GuideRow key={guide.slug} guide={guide} />
                ))}
              </ul>
            </section>
          ))}

          {groups.length === 0 && (
            <div className="flex flex-col gap-3 px-5 py-8 md:px-8">
              <p className="m-0 text-[15px] text-ink">
                ‘{trimmed}’에 맞는 가이드가 아직 없습니다. 전국 목적지 목록에서 반경 1km 주차장을
                비교해 보세요.
              </p>
              <button
                type="button"
                onClick={() => setQuery('')}
                className="inline-flex min-h-11 w-fit items-center text-[14px] font-semibold text-primary hover:underline"
              >
                검색어 지우기
              </button>
            </div>
          )}
        </div>

        <footer className="flex flex-col gap-2 px-5 pt-4 pb-6 md:px-8">
          <NearFallbackLink />
          <a
            href="#guides-top"
            className="inline-flex min-h-11 w-fit items-center gap-1.5 text-[14px] font-semibold text-muted-foreground hover:text-primary"
          >
            <ArrowUp aria-hidden="true" className="size-4" />
            목록 위로
          </a>
        </footer>
      </div>
    </main>
  )
}
