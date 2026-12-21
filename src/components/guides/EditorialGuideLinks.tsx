import { Link } from '@tanstack/react-router'
import { ArrowRight } from 'lucide-react'
import { GuideRow } from '@/components/guides/GuideRow'
import { EDITORIAL_GUIDES } from '@/lib/editorial-guides'

// 홈에서는 많이 찾는 4곳만 보여 주고 나머지는 /guides 한 곳으로 보낸다 (같은 목록을 두 번 보여 주지 않는다)
const FEATURED_SLUGS = ['seongsu-station', 'gangnam-station', 'hongdae-station', 'yeouido-station']

export function EditorialGuideLinks() {
  const featured = FEATURED_SLUGS.map((slug) =>
    EDITORIAL_GUIDES.find((g) => g.slug === slug),
  ).filter((g): g is (typeof EDITORIAL_GUIDES)[number] => Boolean(g))

  return (
    <section aria-labelledby="editorial-guides-title" className="rounded-[10px] bg-white px-5 py-6">
      <h2 id="editorial-guides-title" className="text-xl font-bold text-ink">
        핵심 목적지 주차 가이드
      </h2>
      <p className="mt-2 text-sm leading-6 text-ink-2">
        자주 찾는 역·상권의 주차장을 상황별로 골라 요금과 진입 주의사항을 정리했습니다.
      </p>

      <ul className="m-0 mt-1 list-none divide-y divide-zinc-100 p-0">
        {featured.map((guide) => (
          <GuideRow key={guide.slug} guide={guide} variant="compact" />
        ))}
      </ul>

      <Link
        to="/guides"
        className="mt-3 flex min-h-12 items-center justify-center gap-1.5 rounded-[10px] bg-primary px-4 text-[15px] font-bold text-white transition-opacity hover:opacity-90"
      >
        가이드 {EDITORIAL_GUIDES.length}편 전체 보기
        <ArrowRight aria-hidden="true" className="size-4" />
      </Link>
    </section>
  )
}
