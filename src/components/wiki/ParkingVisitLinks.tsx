import { FoldedLinkList } from '@/components/FoldedLinkList'
import { GuideSection } from '@/components/guides/GuideSection'
import { PARKING_VISIT_CHECKS } from '@/lib/parking-visit-checks'
import { parkingPath } from '@/lib/slug'

export function ParkingVisitLinks() {
  return (
    <GuideSection title="운전자 후기로 살펴본 주차장" sub="먼저 다녀온 운전자가 눈여겨본 점">
      <FoldedLinkList
        items={PARKING_VISIT_CHECKS.map((lot) => ({
          href: parkingPath(lot),
          name: lot.name,
          note: lot.topic,
        }))}
      />
    </GuideSection>
  )
}
