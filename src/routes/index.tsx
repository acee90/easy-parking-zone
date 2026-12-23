import { createFileRoute, Link } from '@tanstack/react-router'
import { ChevronRight } from 'lucide-react'
import { EditorialGuideLinks } from '@/components/guides/EditorialGuideLinks'
import { GuideDotMap } from '@/components/guides/GuideDotMap'
import { GuideSection } from '@/components/guides/GuideSection'
import { DestinationSearch } from '@/components/near/DestinationSearch'
import { ParkingVisitLinks } from '@/components/wiki/ParkingVisitLinks'
import { VerifiedGuideLinks } from '@/components/wiki/VerifiedGuideLinks'
import { HOME_DESTINATIONS } from '@/lib/home-destinations'
import { PARKING_REGIONS } from '@/lib/parking-regions'
import { makeDestinationSlug } from '@/lib/slug'
import { fetchHomeStations, type HomeStation } from '@/server/destinations'

export const Route = createFileRoute('/')({
  // 숫자와 그림은 못 불러와도 검색과 링크는 그대로 보여 준다
  loader: () => fetchHomeStations().catch((): Record<string, HomeStation> => ({})),
  staleTime: 60_000,
  head: () => ({
    links: [{ rel: 'canonical', href: 'https://easy-parking.xyz/' }],
  }),
  component: HomePage,
})

function HomePage() {
  const stations = Route.useLoaderData()
  return (
    <main className="min-h-screen bg-zinc-100 py-3 md:px-4 md:py-6">
      <div className="mx-auto flex max-w-[680px] flex-col divide-y-8 divide-zinc-100 bg-white text-[17px] leading-[1.7] break-keep [overflow-wrap:anywhere] md:rounded-[10px] [&>*]:px-5 [&>*]:py-8">
        <header className="flex flex-col gap-4 !pt-6">
          <h1 className="m-0 text-[28px] font-extrabold leading-[1.3] tracking-[-0.03em] text-ink">
            처음 가는 곳도, 주차는 쉽게.
          </h1>
          <DestinationSearch>
            <nav aria-label="자주 찾는 역 주변 주차장" className="flex flex-col gap-1">
              <h2 className="m-0 text-[14px] font-semibold text-ink-2">자주 찾는 역</h2>
              <ul className="m-0 grid list-none grid-cols-2 gap-x-4 p-0">
                {HOME_DESTINATIONS.map(({ id, name }) => (
                  <li key={id} className="border-b border-zinc-100">
                    <Link
                      to="/near/$slug"
                      params={{ slug: makeDestinationSlug(name, id) }}
                      className="group flex min-h-[76px] items-center gap-3 py-2"
                    >
                      {stations[id] && <GuideDotMap dots={stations[id].dots} small />}
                      <span className="flex min-w-0 flex-col">
                        <span className="text-[18px] font-bold leading-[1.35] text-ink group-hover:text-primary">
                          {name}
                        </span>
                        <span className="text-[14px] leading-[1.5] tabular-nums text-ink-2">
                          주차장{stations[id] ? ` ${stations[id].lotCount}곳` : ''}
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          </DestinationSearch>
          <Link
            to="/near"
            className="flex min-h-12 items-center justify-center gap-1 rounded-[10px] bg-primary px-4 text-[17px] font-bold text-white transition-opacity hover:opacity-90"
          >
            전국 역에서 찾기
            <ChevronRight aria-hidden="true" className="size-5" />
          </Link>
        </header>

        <EditorialGuideLinks />

        <GuideSection title="지역별 주차장">
          <nav aria-label="지역별 주차장" className="grid grid-cols-4 gap-2">
            {PARKING_REGIONS.map((region) => (
              <Link
                key={region.label}
                to="/wiki/region/$region"
                params={{ region: region.label }}
                className="flex min-h-11 items-center justify-center rounded-lg bg-zinc-100 text-[17px] font-semibold text-ink hover:text-primary"
              >
                {region.label}
                <span className="sr-only"> 주차장</span>
              </Link>
            ))}
          </nav>
          <a
            href="/wiki/all"
            className="inline-flex min-h-11 w-fit items-center gap-1 text-[17px] font-semibold text-primary"
          >
            전체 주차장 목록 <ChevronRight aria-hidden="true" className="size-5" />
          </a>
        </GuideSection>

        <VerifiedGuideLinks />
        <ParkingVisitLinks />

        <GuideSection title="쉬운주차장은">
          <p className="m-0 text-ink-2">
            전국 주차장의 위치, 요금과 운영시간, 주차 난이도를 살펴보고 목적지에 맞는 주차장을 찾는
            서비스입니다. 요금과 운영 여부는 바뀔 수 있으니 방문 전에 한 번 더 확인하세요.
          </p>
          <ul className="m-0 flex list-disc flex-col gap-1.5 pl-5 text-ink-2">
            <li>가까운 주차장의 거리와 1시간 요금을 비교합니다.</li>
            <li>주차장마다 요금, 운영시간, 진입 정보와 이용 후기를 봅니다.</li>
            <li>공식 안내를 확인한 곳은 할인 조건과 유의사항을 따로 정리합니다.</li>
          </ul>
        </GuideSection>
      </div>
    </main>
  )
}
