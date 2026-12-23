import { createFileRoute, Link } from '@tanstack/react-router'
import { ChevronRight } from 'lucide-react'
import { DestinationSearch } from '@/components/near/DestinationSearch'
import { PARKING_REGIONS } from '@/lib/parking-regions'
import { fetchDestinationIndex } from '@/server/destinations'
import type { DestinationSummary } from '@/types/parking'

const canonical = 'https://easy-parking.xyz/near'
const title = '목적지별 주차장 찾기 | 쉬운주차장'
const description =
  '방문할 역과 목적지를 지역별로 찾고 주변 주차장의 거리, 요금과 운영시간을 비교하세요.'

export const Route = createFileRoute('/near/')({
  loader: () => fetchDestinationIndex(),
  staleTime: 60_000,
  head: () => ({
    meta: [
      { title },
      { name: 'description', content: description },
      { name: 'robots', content: 'index, follow' },
      { property: 'og:title', content: title },
      { property: 'og:description', content: description },
      { property: 'og:url', content: canonical },
    ],
  }),
  component: DestinationDirectory,
})

function DestinationDirectory() {
  const destinations = Route.useLoaderData()
  const groups = [...PARKING_REGIONS.map((r) => r.label), null]
    .map((region) => ({
      region,
      id: `region-${region ?? '기타'}`,
      destinations: destinations
        .filter((d) => d.region === region)
        .sort((a, b) => b.lotCount - a.lotCount || a.name.localeCompare(b.name, 'ko')),
    }))
    .filter((group) => group.destinations.length > 0)

  return (
    <main className="min-h-screen bg-zinc-100 py-3 md:px-4 md:py-6">
      <link rel="canonical" href={canonical} />
      <div className="mx-auto max-w-[680px] bg-white text-[17px] break-keep [overflow-wrap:anywhere] md:rounded-[10px]">
        <header className="flex flex-col gap-4 px-5 pt-6 pb-5">
          <div className="flex flex-col gap-2">
            <h1 className="m-0 text-[28px] font-extrabold leading-[1.3] tracking-[-0.03em] text-ink">
              목적지별 주차장 찾기
            </h1>
            <p className="m-0 leading-[1.6] text-ink-2">
              전국 {destinations.length.toLocaleString('ko-KR')}개 역 주변의 주차장을 거리와
              요금으로 비교하세요.
            </p>
          </div>
          <DestinationSearch />
        </header>
        <nav
          aria-label="지역 바로가기"
          className="sticky top-0 z-10 flex overflow-x-auto border-y border-zinc-100 bg-white px-3.5"
        >
          {groups.map(({ id, region, destinations: entries }) => (
            <a
              key={id}
              href={`#${id}`}
              className="inline-flex min-h-11 shrink-0 items-center px-2 text-[14px] font-semibold whitespace-nowrap text-ink-2 hover:text-primary focus-visible:outline-offset-[-2px]"
            >
              {region ?? '기타'}
              <span className="ml-1 font-normal tabular-nums text-muted-foreground">
                {entries.length}
              </span>
            </a>
          ))}
        </nav>
        <div className="divide-y-8 divide-zinc-100">
          {groups.map(({ id, region, destinations: entries }) => (
            <section
              key={id}
              id={id}
              aria-labelledby={`${id}-title`}
              className="scroll-mt-11 px-5 py-7"
            >
              <h2
                id={`${id}-title`}
                className="m-0 text-[22px] font-extrabold tracking-[-0.02em] text-ink"
              >
                {region ?? '기타 지역'}{' '}
                <span className="text-[14px] font-normal tracking-normal text-muted-foreground">
                  역 {entries.length}곳 · 주차장이 많은 순
                </span>
              </h2>
              <StationGrid entries={entries.slice(0, INITIAL)} />
              {entries.length > INITIAL && (
                <details className="group/fold">
                  <summary className="flex min-h-12 scroll-mt-14 cursor-pointer list-none items-center justify-center gap-1 text-[14px] font-semibold text-ink-2 hover:text-primary [&::-webkit-details-marker]:hidden">
                    <span className="group-open/fold:hidden">
                      나머지 {entries.length - INITIAL}곳 더 보기
                    </span>
                    <span className="hidden group-open/fold:inline">접기</span>
                    <ChevronRight
                      aria-hidden="true"
                      className="size-4 rotate-90 group-open/fold:-rotate-90"
                    />
                  </summary>
                  <StationGrid entries={entries.slice(INITIAL)} />
                </details>
              )}
              {region && (
                <Link
                  to="/wiki/region/$region"
                  params={{ region }}
                  className="mt-1 inline-flex min-h-11 scroll-mt-14 items-center gap-1 text-[14px] font-semibold text-primary"
                >
                  {region} 지역 주차장 보기
                  <ChevronRight aria-hidden="true" className="size-4" />
                </Link>
              )}
            </section>
          ))}
        </div>
      </div>
    </main>
  )
}

/** 지역마다 처음에 펼쳐 두는 역 수 */
const INITIAL = 12

function StationGrid({ entries }: { entries: DestinationSummary[] }) {
  return (
    <ul className="m-0 mt-2 grid list-none grid-cols-2 gap-x-5 p-0">
      {entries.map((d) => (
        <li key={d.id} className="border-b border-zinc-100">
          <Link
            to="/near/$slug"
            params={{ slug: d.slug }}
            className="flex min-h-12 scroll-mt-14 items-center justify-between gap-2 py-2 font-semibold leading-[1.35] text-ink hover:text-primary"
          >
            <span className="min-w-0">
              {d.name}
              <span className="sr-only"> 근처 주차장</span>
            </span>
            <span className="shrink-0 text-[14px] font-normal tabular-nums text-muted-foreground">
              {d.lotCount}곳
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}
