import { Link } from '@tanstack/react-router'
import { ChevronRight } from 'lucide-react'
import { GuideRow } from '@/components/guides/GuideRow'
import { GuideSection } from '@/components/guides/GuideSection'
import { EDITORIAL_GUIDES } from '@/lib/editorial-guides'

// 홈에서는 많이 찾는 4곳만 보여 주고 나머지는 /guides 한 곳으로 보낸다 (같은 목록을 두 번 보여 주지 않는다)
const FEATURED_SLUGS = ['seongsu-station', 'gangnam-station', 'hongdae-station', 'yeouido-station']

export function EditorialGuideLinks() {
  const featured = FEATURED_SLUGS.map((slug) =>
    EDITORIAL_GUIDES.find((g) => g.slug === slug),
  ).filter((g): g is (typeof EDITORIAL_GUIDES)[number] => Boolean(g))

  return (
    <GuideSection title="주차 가이드" sub="자주 찾는 역마다 어디에 댈지 골라 두었습니다">
      <ul className="m-0 -my-2 list-none divide-y divide-zinc-100 p-0">
        {featured.map((guide) => (
          <GuideRow key={guide.slug} guide={guide} />
        ))}
      </ul>
      <Link
        to="/guides"
        className="flex min-h-12 items-center justify-center gap-1 rounded-[10px] bg-zinc-100 px-4 text-[17px] font-bold text-ink hover:text-primary"
      >
        가이드 {EDITORIAL_GUIDES.length}편 모두 보기
        <ChevronRight aria-hidden="true" className="size-5" />
      </Link>
    </GuideSection>
  )
}
