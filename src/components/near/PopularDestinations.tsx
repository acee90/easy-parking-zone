import { Link } from '@tanstack/react-router'
import { POPULAR_DESTINATIONS } from '@/lib/popular-destinations'
import { makeDestinationSlug } from '@/lib/slug'

export function PopularDestinations({ region }: { region?: string }) {
  const destinations = POPULAR_DESTINATIONS.filter((d) => !region || d.region === region)
  if (!destinations.length) return null
  return (
    <nav aria-label="역 주변 주차장" className="rounded-[10px] bg-white px-5 py-5">
      <h2 className="text-xl font-bold">역 주변 주차장</h2>
      <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-2">
        {destinations.map(({ id, name }) => (
          <li key={id}>
            <Link
              to="/near/$slug"
              params={{ slug: makeDestinationSlug(name, id) }}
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
