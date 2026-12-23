import { createFileRoute, Link } from '@tanstack/react-router'
import { ArrowUp, ArrowUpRight, ChevronRight, Search } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { formatKoreanDate, GuideRow } from '@/components/guides/GuideRow'
import {
  EDITORIAL_GUIDES,
  type EditorialGuide,
  GUIDE_AREAS,
  GUIDE_INDEX_LASTMOD,
} from '@/lib/editorial-guides'
import { buildGuideIndexJsonLd } from '@/lib/guide-jsonld'
import { SITE_SEO_NAME } from '@/lib/site'
import { searchDestinations } from '@/server/destinations'
import { fetchGuideMapDots, type GuideMapDots } from '@/server/guides'
import type { DestinationSummary } from '@/types/parking'

const CANONICAL = 'https://easy-parking.xyz/guides'
const TITLE = '핵심 목적지 주차 가이드 (2026) | 쉬운주차장'
const DESCRIPTION =
  '성수역·강남역·홍대입구역·여의도역·판교역·대전역·부산역 등 주요 목적지 주차장의 1·2·4시간 예상 요금, 공식 할인 조건, 진입 주의사항을 비교합니다.'

const byName = (a: EditorialGuide, b: EditorialGuide) =>
  a.destinationName.localeCompare(b.destinationName, 'ko')

function normalize(text: string): string {
  return text.replace(/\s+/g, '').toLowerCase()
}

/** '성수동'·'잠실역 주차장'처럼 쳐도 걸리도록 꼬리말을 뗀다. 두 글자 미만이 되면 떼지 않는다 */
function strip(query: string, tail: RegExp): string {
  const q = normalize(query)
  const stripped = q.replace(tail, '')
  return stripped.length >= 2 ? stripped : q
}

/** 목적지명·주제·핵심 사실·추천 주차장 이름에서 찾는다 */
function matchesQuery(guide: EditorialGuide, query: string): boolean {
  const has = (texts: string[], q: string) => texts.some((t) => normalize(t).includes(q))
  const names = [guide.destinationName, guide.topic]
  // 「서울역」에서 「역」까지 뗀 「서울」은 목적지 이름에만 견준다. 지역까지 보면 서울 가이드가 모두 걸린다
  return (
    has(names, strip(query, /(주차장|역|동|점)+$/)) ||
    has(
      [
        ...names,
        guide.region,
        guide.title,
        guide.keyFact.text,
        ...guide.picks.map((p) => p.lotName),
      ],
      strip(query, /주차장$/),
    )
  )
}

type DestinationLookup = { query: string; results: DestinationSummary[] } | null

/**
 * 가이드가 없을 때 같은 검색어로 전국 목적지(헤더 검색과 같은 서버 함수)를 찾는다.
 * 검색창을 하나로 유지하려는 것 — 페이지 검색에서 0건이면 헤더 검색을 다시 쓰게 만들지 않는다.
 */
function useDestinationFallback(query: string, enabled: boolean): DestinationLookup {
  const [lookup, setLookup] = useState<DestinationLookup>(null)
  useEffect(() => {
    if (!enabled || query.length < 2) return
    let cancelled = false
    const timer = setTimeout(() => {
      searchDestinations({ data: { query } })
        .catch(() => [] as DestinationSummary[])
        .then((results) => {
          if (!cancelled) setLookup({ query, results })
        })
    }, 250)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [query, enabled])
  return enabled && lookup?.query === query ? lookup : null
}

/** 스크롤에 따라 지금 보고 있는 묶음 id. 탭에 현재 위치를 표시한다 */
function useActiveSection(ids: string[]): string | null {
  const [active, setActive] = useState<string | null>(null)
  const key = ids.join(',')
  useEffect(() => {
    const sections = key
      .split(',')
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => Boolean(el))
    if (sections.length === 0) return
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting)
        if (visible.length > 0) setActive(visible[0].target.id)
      },
      { rootMargin: '-56px 0px -60% 0px' },
    )
    for (const el of sections) observer.observe(el)
    return () => observer.disconnect()
  }, [key])
  return active
}

export const Route = createFileRoute('/guides/')({
  // 그림은 장식이라 못 불러와도 목록은 그대로 보여 준다
  loader: () => fetchGuideMapDots().catch((): GuideMapDots => ({})),
  // 실패한 결과를 오래 붙들지 않는다. 서버에서 하루 캐시하므로 다시 불러도 가볍다
  staleTime: 60_000,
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

function NearFallbackLink() {
  return (
    <Link
      to="/near"
      className="group flex min-h-12 items-center justify-between gap-3 border-y border-zinc-100 py-3 text-[17px] font-semibold text-ink transition-colors hover:text-primary"
    >
      <span>
        목록에 없는 역·상권은 <span className="text-primary">전국 목적지별 주차장 찾기</span>
      </span>
      <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-primary" />
    </Link>
  )
}

function GuidesIndexPage() {
  const mapDots = Route.useLoaderData()
  const jsonLd = buildGuideIndexJsonLd(EDITORIAL_GUIDES)
  const [query, setQuery] = useState('')
  const inputId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const trimmed = query.trim()

  const groups = GUIDE_AREAS.map((area, index) => ({
    area,
    id: `area-${index + 1}`,
    guides: EDITORIAL_GUIDES.filter((g) => g.area === area && matchesQuery(g, trimmed)).sort(
      byName,
    ),
  })).filter((g) => g.guides.length > 0)
  const matchCount = groups.reduce((sum, g) => sum + g.guides.length, 0)
  const noGuide = trimmed.length > 0 && matchCount === 0
  const destinations = useDestinationFallback(trimmed, noGuide)
  const activeId = useActiveSection(groups.map((g) => g.id))
  const showTabs = !trimmed && groups.length > 1

  let status = ''
  if (trimmed && matchCount > 0) status = `‘${trimmed}’ 가이드 ${matchCount}편`
  else if (noGuide && trimmed.length < 2) status = '두 글자 이상 입력하세요.'
  else if (noGuide && !destinations)
    status = `‘${trimmed}’ 가이드는 아직 없습니다. 목적지를 찾는 중…`
  else if (noGuide && destinations && destinations.results.length > 0)
    status = `‘${trimmed}’ 가이드는 아직 없습니다. 대신 주변 주차장을 비교한 목적지 ${destinations.results.length}곳이 있습니다.`
  else if (noGuide) status = `‘${trimmed}’ 가이드와 목적지를 찾지 못했습니다.`

  // 휴대폰에서는 키보드가 화면 아래 절반을 가린다. 검색창을 위로 올려 결과 상태가 보이게 한다
  const liftInput = () => {
    if (window.matchMedia('(max-width: 767px)').matches) {
      inputRef.current?.scrollIntoView({ block: 'start', behavior: 'instant' })
    }
  }

  return (
    <main className="min-h-screen bg-zinc-100 py-3 md:px-4 md:py-6">
      <link rel="canonical" href={CANONICAL} />
      <script
        type="application/ld+json"
        // biome-ignore lint/security/noDangerouslySetInnerHtml: JSON.stringify output is safe
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <div
        id="guides-top"
        tabIndex={-1}
        className="mx-auto max-w-[680px] bg-white md:rounded-[10px] break-keep [overflow-wrap:anywhere] focus:outline-none"
      >
        <header className="flex flex-col gap-5 px-5 pt-6 pb-5">
          <nav
            aria-label="breadcrumb"
            className="flex items-center gap-1 text-[14px] text-muted-foreground"
          >
            <Link
              to="/"
              className="-mx-4 -my-3 inline-flex items-center px-4 py-3 hover:text-ink hover:underline"
            >
              홈
            </Link>
            <ChevronRight aria-hidden="true" className="size-3.5" />
            <span className="font-medium text-ink" aria-current="page">
              주차 가이드
            </span>
          </nav>

          <div className="flex flex-col gap-2">
            <h1 className="m-0 text-[28px] font-extrabold leading-[1.3] tracking-[-0.03em] text-ink">
              핵심 목적지 주차 가이드
            </h1>
            <p className="m-0 text-[17px] leading-[1.6] text-ink-2">
              역·상권 {EDITORIAL_GUIDES.length}곳에서 어디에 댈지 골라 두었습니다. 작은 그림의 점은
              비교한 주차장, 바깥 원은 1km입니다.
            </p>
          </div>

          <div className="flex flex-col gap-2">
            <label htmlFor={inputId} className="text-[14px] font-semibold text-ink">
              역·상권·장소로 찾기
            </label>
            <div className="relative">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-zinc-600"
              />
              <input
                ref={inputRef}
                id={inputId}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onFocus={liftInput}
                placeholder="예: 잠실, 성수, 백화점"
                autoComplete="off"
                enterKeyHint="search"
                aria-controls="guide-results"
                aria-describedby={`${inputId}-status`}
                className="h-12 w-full scroll-mt-3 rounded-[10px] bg-zinc-100 pr-4 pl-10 text-[17px] text-ink placeholder:text-zinc-600"
              />
            </div>
            <p
              id={`${inputId}-status`}
              role="status"
              className="m-0 min-h-5 text-[14px] text-ink-2 empty:min-h-0"
            >
              {status}
            </p>

            {noGuide && destinations && destinations.results.length > 0 && (
              <ul className="m-0 list-none divide-y divide-zinc-100 border-y border-zinc-100 p-0">
                {destinations.results.map((d) => (
                  <li key={d.id}>
                    <Link
                      to="/near/$slug"
                      params={{ slug: d.slug }}
                      className="group flex min-h-12 items-center justify-between gap-3 py-3 text-[17px] font-semibold text-ink hover:text-primary"
                    >
                      <span>
                        {d.name} 근처 주차장
                        <span className="ml-1.5 font-normal tabular-nums text-muted-foreground">
                          {d.lotCount}곳 비교
                        </span>
                      </span>
                      <ArrowUpRight aria-hidden="true" className="size-5 shrink-0 text-primary" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}

            {(!trimmed || (noGuide && destinations !== null)) && <NearFallbackLink />}

            {noGuide && (
              <button
                type="button"
                onClick={() => {
                  setQuery('')
                  inputRef.current?.focus()
                }}
                className="inline-flex min-h-11 w-fit items-center text-[14px] font-semibold text-muted-foreground hover:text-primary"
              >
                검색어 지우고 가이드 {EDITORIAL_GUIDES.length}편 모두 보기
              </button>
            )}
          </div>
        </header>

        {showTabs && (
          <nav
            aria-label="지역 바로가기"
            className="sticky top-0 z-10 flex overflow-x-auto border-y border-zinc-100 bg-white px-3.5 "
          >
            {groups.map(({ id, area, guides }) => {
              const current = activeId === id
              return (
                <a
                  key={id}
                  href={`#${id}`}
                  aria-current={current ? 'location' : undefined}
                  className={`inline-flex min-h-11 shrink-0 items-center border-b-2 px-1.5 text-[14px] font-semibold whitespace-nowrap hover:text-primary focus-visible:outline-offset-[-2px] md:px-2.5 ${current ? 'border-primary text-primary' : 'border-transparent text-ink-2'}`}
                >
                  {area.replace(/^서울 /, '')}
                  <span className="ml-1 font-normal tabular-nums text-muted-foreground">
                    {guides.length}
                  </span>
                </a>
              )
            })}
          </nav>
        )}

        <div
          id="guide-results"
          className={`divide-y divide-zinc-100 ${showTabs ? '' : 'border-t border-zinc-100'}`}
        >
          {groups.map(({ id, area, guides }) => (
            <section
              key={id}
              id={id}
              aria-labelledby={`${id}-title`}
              className="scroll-mt-12 px-5 pt-7 pb-3"
            >
              <h2
                id={`${id}-title`}
                className="m-0 text-[22px] font-extrabold tracking-[-0.02em] text-ink"
              >
                {area}{' '}
                <span className="text-[14px] font-normal tabular-nums text-muted-foreground">
                  {guides.length}편
                </span>
              </h2>
              <ul className="m-0 mt-1 list-none divide-y divide-zinc-100 p-0">
                {guides.map((guide) => (
                  <GuideRow key={guide.slug} guide={guide} dots={mapDots[guide.slug]} />
                ))}
              </ul>
            </section>
          ))}
        </div>

        {matchCount > 0 && (
          <footer className="flex flex-col gap-2 border-t border-zinc-100 px-5 pt-4 pb-6">
            <NearFallbackLink />
            <details className="group/details">
              <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1.5 text-[14px] font-semibold text-ink-2 hover:text-primary [&::-webkit-details-marker]:hidden">
                <ChevronRight
                  aria-hidden="true"
                  className="size-4 transition-transform group-open/details:rotate-90"
                />
                가이드는 이렇게 만들었습니다
              </summary>
              <p className="m-0 pb-2 pl-5.5 text-[17px] leading-[1.7] text-ink-2">
                자주 찾는 역·상권마다 짧은 용무·오래 머묾·큰 차량처럼 상황별로 주차장을 골랐습니다.
                요금과 운영시간은 운영기관 공식 안내, 공공데이터, 이용자 후기의 출처를 구분해
                적었고, 1·2·4시간 예상 요금과 진입 주의사항을 함께 정리했습니다. 운전이 아직
                서툴다면 각 가이드의 <strong className="font-semibold text-ink">초보라면</strong>
                부터 확인하세요. 최근 갱신{' '}
                <time dateTime={GUIDE_INDEX_LASTMOD}>{formatKoreanDate(GUIDE_INDEX_LASTMOD)}</time>.
              </p>
            </details>
            {matchCount >= 5 && (
              <a
                href="#guides-top"
                className="inline-flex min-h-11 w-fit items-center gap-1.5 text-[14px] font-semibold text-muted-foreground hover:text-primary"
              >
                <ArrowUp aria-hidden="true" className="size-4" />
                목록 위로
              </a>
            )}
          </footer>
        )}
      </div>
    </main>
  )
}
