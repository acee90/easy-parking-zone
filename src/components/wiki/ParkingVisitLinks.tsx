import { PARKING_VISIT_CHECKS } from '@/lib/parking-visit-checks'
import { parkingPath } from '@/lib/slug'

export function ParkingVisitLinks() {
  return (
    <section aria-labelledby="visit-title" className="mt-6 border-t border-zinc-100 pt-5">
      <h2 id="visit-title" className="text-xl font-bold text-ink">
        운전자 후기로 살펴본 주차장
      </h2>
      <p className="mt-2 text-sm leading-6 text-ink-2">
        진입로부터 출차까지, 먼저 다녀온 운전자가 어떤 점을 눈여겨봤는지 살펴보세요.
      </p>
      <ul className="mt-3 divide-y divide-zinc-100">
        {PARKING_VISIT_CHECKS.map((lot) => (
          <li key={lot.id}>
            <a
              href={parkingPath(lot)}
              className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 py-3 text-sm hover:underline"
            >
              <span className="font-semibold text-primary">{lot.name}</span>
              <span className="text-ink-2">{lot.topic}</span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  )
}
