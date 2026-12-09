import { createFileRoute, Link } from '@tanstack/react-router'
import { PARKING_REGIONS } from '@/lib/parking-regions'
import { fetchDestinationIndex } from '@/server/destinations'

const canonical = 'https://easy-parking.xyz/near'
const title = '목적지별 주차장 찾기 | 쉬운주차장'
const description =
  '방문할 역과 목적지를 지역별로 찾고 주변 주차장의 거리, 요금과 운영시간을 비교하세요.'

export const Route = createFileRoute('/near/')({
  loader: () => fetchDestinationIndex(),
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
        .sort((a, b) => a.name.localeCompare(b.name, 'ko')),
    }))
    .filter((group) => group.destinations.length > 0)

  return (
    <main className="min-h-screen bg-zinc-100 px-4 py-6 md:py-10">
      <link rel="canonical" href={canonical} />
      <div className="mx-auto max-w-5xl divide-y divide-zinc-100 rounded-[10px] bg-white">
        <header className="space-y-4 px-5 py-6 md:px-8">
          <h1 className="text-2xl font-bold text-ink md:text-3xl">목적지별 주차장 찾기</h1>
          <p className="text-sm text-ink-2">
            목적지 {destinations.length.toLocaleString('ko-KR')}곳 주변의 주차장을 거리와 요금으로
            비교하세요.
          </p>
          <nav aria-label="지역 바로가기" className="flex flex-wrap gap-x-4 gap-y-2">
            {groups.map(({ id, region }) => (
              <a
                key={id}
                href={`#${id}`}
                className="text-sm font-semibold text-primary hover:underline"
              >
                {region ?? '기타 지역'}
              </a>
            ))}
          </nav>
        </header>
        {groups.map(({ id, region, destinations: entries }) => (
          <section
            key={id}
            id={id}
            aria-labelledby={`${id}-title`}
            className="scroll-mt-4 px-5 py-6 md:px-8"
          >
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
              <h2 id={`${id}-title`} className="text-lg font-bold text-ink">
                {region ?? '기타 지역'}{' '}
                <span className="text-sm font-normal text-muted-foreground">
                  {entries.length}곳
                </span>
              </h2>
              {region && (
                <Link
                  to="/wiki/region/$region"
                  params={{ region }}
                  className="text-sm text-primary hover:underline"
                >
                  {region} 지역 주차장 보기
                </Link>
              )}
            </div>
            <ul className="grid grid-cols-2 gap-x-5 sm:grid-cols-3 lg:grid-cols-4">
              {entries.map((d) => (
                <li key={d.id}>
                  <Link
                    to="/near/$slug"
                    params={{ slug: d.slug }}
                    className="block py-2 text-sm text-ink hover:text-primary hover:underline"
                  >
                    {d.name} 근처 주차장
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </main>
  )
}
