import { Link } from '@tanstack/react-router'
import { POPULAR_DESTINATIONS } from '@/lib/popular-destinations'
import { makeDestinationSlug } from '@/lib/slug'
import type { DestinationSummary } from '@/types/parking'

const featured = POPULAR_DESTINATIONS.map(({ id, name }) => ({
  id,
  name,
  slug: makeDestinationSlug(name, id),
}))

export function PopularDestinations({
  region,
  destinations = featured,
}: {
  region?: string
  destinations?: Pick<DestinationSummary, 'id' | 'name' | 'slug'>[]
}) {
  if (!destinations.length)
    return (
      <Link to="/near" className="inline-block text-sm font-semibold text-primary hover:underline">
        전국 목적지별 주차장 보기
      </Link>
    )
  return (
    <nav aria-label="목적지 주변 주차장" className="rounded-[10px] bg-white px-5 py-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-xl font-bold">
          {region ? `${region} 주요 목적지 주변 주차장` : '목적지 주변 주차장'}
        </h2>
        <Link
          to="/near"
          hash={region ? `region-${region}` : undefined}
          className="text-sm font-semibold text-primary hover:underline"
        >
          {region ? `${region} 목적지 전체 보기` : '전국 목적지 보기'}
        </Link>
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-2">
        {destinations.map(({ id, name, slug }) => (
          <li key={id}>
            <Link
              to="/near/$slug"
              params={{ slug }}
              className="inline-block py-1 text-sm font-semibold text-primary hover:underline"
            >
              {name} 근처 주차장
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}
