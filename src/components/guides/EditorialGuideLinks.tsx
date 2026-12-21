import { Link } from '@tanstack/react-router'
import { ArrowRight } from 'lucide-react'
import { EDITORIAL_GUIDES } from '@/lib/editorial-guides'

const FEATURED_SLUGS = [
  'seongsu-station',
  'gangnam-station',
  'hongdae-station',
  'yeouido-station',
  'pangyo-station',
  'daejeon-station',
]

export function EditorialGuideLinks() {
  const featured = FEATURED_SLUGS.map((slug) =>
    EDITORIAL_GUIDES.find((g) => g.slug === slug),
  ).filter((g): g is (typeof EDITORIAL_GUIDES)[number] => Boolean(g))
  const rest = EDITORIAL_GUIDES.filter((g) => !FEATURED_SLUGS.includes(g.slug))

  return (
    <section aria-labelledby="editorial-guides-title" className="rounded-[10px] bg-white px-5 py-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="editorial-guides-title" className="text-xl font-bold text-ink">
          핵심 목적지 주차 가이드
        </h2>
        <Link
          to="/guides"
          className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline"
        >
          전체 {EDITORIAL_GUIDES.length}편 보기
          <ArrowRight className="size-4" />
        </Link>
      </div>
      <p className="mt-2 text-sm leading-6 text-ink-2">
        주요 역과 상권별로 1·2·4시간 예상 요금, 공식 확인 할인 조건, 진입 주의사항을 정리했습니다.
      </p>

      <ul className="mt-3 divide-y divide-zinc-100">
        {featured.map((guide) => (
          <li key={guide.slug} className="py-3">
            <Link
              to="/guides/$slug"
              params={{ slug: guide.slug }}
              className="group block space-y-1"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-md bg-zinc-100 px-2 py-0.5 text-[11px] font-semibold text-ink">
                  {guide.region}
                </span>
                <span className="font-semibold text-ink transition-colors group-hover:text-primary group-hover:underline">
                  {guide.title}
                </span>
              </div>
              <p className="line-clamp-1 text-sm text-ink-2">{guide.lead}</p>
            </Link>
          </li>
        ))}
      </ul>

      {rest.length > 0 && (
        <nav aria-label="추가 주차 가이드" className="mt-4 border-t border-zinc-100 pt-4">
          <ul className="flex flex-wrap gap-x-5 gap-y-2">
            {rest.map((guide) => (
              <li key={guide.slug}>
                <Link
                  to="/guides/$slug"
                  params={{ slug: guide.slug }}
                  className="inline-block py-1 text-sm font-semibold text-primary hover:underline"
                >
                  {guide.destinationName} 주차 가이드
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </section>
  )
}
