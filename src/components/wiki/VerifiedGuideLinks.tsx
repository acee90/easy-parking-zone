import { FoldedLinkList } from '@/components/FoldedLinkList'
import { GuideSection } from '@/components/guides/GuideSection'
import { VERIFIED_PARKING_GUIDES, verifiedGuidePath } from '@/lib/verified-parking-guides'

export function VerifiedGuideLinks({ compact = false }: { compact?: boolean }) {
  if (compact)
    return (
      <nav
        aria-label="공식 정보로 확인한 주차 안내"
        className="shrink-0 overflow-x-auto bg-white px-3 py-2 text-xs"
      >
        <div className="flex min-w-max items-center gap-4">
          <span className="font-semibold">방문 전 주차 안내</span>
          {VERIFIED_PARKING_GUIDES.map((guide) => (
            <a
              key={guide.id}
              href={verifiedGuidePath(guide)}
              className="text-primary hover:underline"
            >
              {guide.name}
            </a>
          ))}
        </div>
      </nav>
    )
  return (
    <GuideSection
      title="공식 안내로 확인한 주차장"
      sub="무료 회차와 무료 주차는 다릅니다. 요금과 할인 조건을 확인하고 출발하세요."
    >
      <FoldedLinkList
        items={VERIFIED_PARKING_GUIDES.map((guide) => ({
          href: verifiedGuidePath(guide),
          name: guide.name,
          note: guide.summary,
        }))}
      />
    </GuideSection>
  )
}
