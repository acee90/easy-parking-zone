import type { CuratedLotLink } from '@/lib/curated-lots'

/** 지역 허브와 목적지 페이지에서 확인을 마친 주차장 상세로 잇는 목록 */
export function CuratedLotLinks({
  title,
  description,
  lots,
  className = '',
}: {
  title: string
  description: string
  lots: CuratedLotLink[]
  className?: string
}) {
  if (!lots.length) return null
  return (
    <section aria-label={title} className={className}>
      <h2 className="text-xl font-bold">{title}</h2>
      <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{description}</p>
      <ul className="mt-3 divide-y divide-zinc-100">
        {lots.map((lot) => (
          <li key={lot.id} className="py-1.5">
            <a
              href={lot.path}
              className="inline-flex min-h-11 items-center font-semibold text-primary hover:underline"
            >
              {lot.name}
            </a>
            <p className="pb-1.5 text-sm leading-relaxed text-ink-2">{lot.note}</p>
          </li>
        ))}
      </ul>
    </section>
  )
}
