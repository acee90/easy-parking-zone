import { createFileRoute, getRouteApi, Link, useRouter } from '@tanstack/react-router'
import { ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { ReviewForm } from '@/components/parking-reputation/ReviewForm'
import { ReviewSection } from '@/components/parking-reputation/ReviewSection'
import { DestinationsForLotSection } from '@/components/wiki/DestinationsForLotSection'
import { FaqSection } from '@/components/wiki/FaqSection'
import { LotFacilitySummarySection } from '@/components/wiki/LotFacilitySummarySection'
import { LotHeroSection } from '@/components/wiki/LotHeroSection'
import { LotLocationSection, type SavedNote } from '@/components/wiki/LotLocationSection'
import { NearbyPlacesSection } from '@/components/wiki/NearbyPlacesSection'
import { RelatedParkingLotsSection } from '@/components/wiki/RelatedParkingLotsSection'
import { StayFeeSection, stayFeeRows } from '@/components/wiki/StayFeeSection'
import { VerifiedParkingGuideSection } from '@/components/wiki/VerifiedParkingGuideSection'
import { describeEase } from '@/lib/geo-utils'
import { DEFAULT_FIELD_SOURCES, stripUnverifiedEdits } from '@/lib/lot-field-groups'
import {
  buildBreadcrumbJsonLd,
  buildParkingFaqJsonLd,
  buildParkingLotJsonLd,
  getParkingCanonicalUrl,
} from '@/lib/parking-jsonld'
import { getDistrictForAddress, getRegionForAddress } from '@/lib/parking-regions'
import { getParkingVisitCheck } from '@/lib/parking-visit-checks'
import { shouldIndexParkingDetail } from '@/lib/seo-indexing'
import { makeParkingSlug } from '@/lib/slug'
import { getStoredDifficultyNotes } from '@/lib/stored-difficulty-notes'
import { getVerifiedParkingGuide } from '@/lib/verified-parking-guides'

const parentRoute = getRouteApi('/wiki/$slug')

export const Route = createFileRoute('/wiki/$slug/')({
  component: WikiDetailPage,
})

/** 주차장마다 새로 그린다. 쓰던 별점과 글이 다음에 연 주차장으로 넘어가지 않게 한다 */
function WikiDetailPage() {
  const { lot } = parentRoute.useLoaderData()
  return <WikiDetail key={lot.id} />
}

function WikiDetail() {
  const { lot, nearbyPlaces, reviews, tabCounts, relatedLots, destinations } =
    parentRoute.useLoaderData()

  const router = useRouter()
  const [reviewKey, setReviewKey] = useState(0)
  const verifiedGuide = getVerifiedParkingGuide(lot.id)
  const visitCheck = getParkingVisitCheck(lot.id)
  const summary = verifiedGuide ? undefined : lot.aiSummary
  // 공식 안내 페이지는 저장된 요약을 통째로 싣지 않고 난이도 문장만 따로 보여 준다
  const difficultyNotes = verifiedGuide ? getStoredDifficultyNotes(lot) : null
  const pricingTip = verifiedGuide ? undefined : lot.aiTipPricing
  const slug = makeParkingSlug(lot.name, lot.id)
  // TanStack Start head API의 links/scripts가 SSR HTML에 직렬화 안 되어
  // React 19 metadata hoisting으로 head에 inject한다.
  const canonicalUrl = getParkingCanonicalUrl(lot)
  // 구조화 데이터에는 관리자가 확인하지 않은 유저 제보를 넣지 않는다.
  // 화면은 「유저제보」 배지로 근거를 밝히고 보여주지만, 그 표시는 구글까지 따라가지 않는다.
  const seoLot = stripUnverifiedEdits(lot, lot.fieldSources ?? DEFAULT_FIELD_SOURCES)
  // 별점 마크업은 실사용자 리뷰가 있을 때만 (시드 제외)
  const lotJsonLd = buildParkingLotJsonLd(
    seoLot,
    tabCounts.realReviews ?? 0,
    tabCounts.realReviewScore ?? null,
  )
  const faqJsonLd = buildParkingFaqJsonLd(seoLot, relatedLots)
  const region = getRegionForAddress(lot.address)
  // 시군구 페이지는 색인 대상 상세만 모은다. 대상이 아닌 곳은 그 페이지가 없을 수 있어 잇지 않는다.
  const district = shouldIndexParkingDetail(seoLot, tabCounts)
    ? (getDistrictForAddress(lot.address)?.district ?? null)
    : null
  const breadcrumbJsonLd = buildBreadcrumbJsonLd(lot, region, district)
  const alternativeTip = verifiedGuide ? undefined : lot.aiTipAlternative
  const savedNotes: SavedNote[] = verifiedGuide
    ? []
    : [
        { title: '진입할 때', text: lot.aiTipVisit },
        { title: '주차장 요약', text: summary },
        { title: '요금 팁', text: pricingTip },
        { title: '다른 주차장', text: alternativeTip },
      ].flatMap(({ title, text }) => (text ? [{ title, text }] : []))
  const hasFeeBand = verifiedGuide ? !verifiedGuide.pricing.isFree : stayFeeRows(lot).length > 0
  const ease = describeEase(
    lot.difficulty,
    tabCounts.realReviews ?? 0,
    tabCounts.realReviewScore ?? null,
  )

  return (
    <div className="min-h-screen bg-zinc-100">
      <link rel="canonical" href={canonicalUrl} />
      <script
        type="application/ld+json"
        // biome-ignore lint/security/noDangerouslySetInnerHtml: JSON.stringify output is safe
        dangerouslySetInnerHTML={{ __html: JSON.stringify(lotJsonLd) }}
      />
      {faqJsonLd && (
        <script
          type="application/ld+json"
          // biome-ignore lint/security/noDangerouslySetInnerHtml: JSON.stringify output is safe
          dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
        />
      )}
      <script
        type="application/ld+json"
        // biome-ignore lint/security/noDangerouslySetInnerHtml: JSON.stringify output is safe
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      {/* 흰 시트 한 장을 선으로 나눈다 (docs/design-docs/surface-rules.md §4).
          모바일 화면이 기준이고, 넓은 화면은 같은 배치를 가운데 한 칼럼으로 보여 준다. */}
      <div className="mx-auto max-w-[680px] break-keep text-[17px] [overflow-wrap:anywhere] leading-[1.65] sm:px-4 sm:py-5">
        <div className="flex flex-col divide-y divide-zinc-100 bg-white sm:rounded-[10px] [&>*]:px-4 [&>*]:py-6 sm:[&>*]:px-6 [&>:first-child]:pt-1">
          <div className="flex flex-col">
            <nav
              aria-label="breadcrumb"
              className="mb-1 flex items-center gap-1 text-[14px] text-muted-foreground"
            >
              <Link
                to="/wiki"
                className="inline-flex min-h-11 shrink-0 items-center transition-colors hover:text-foreground hover:underline"
              >
                둘러보기
              </Link>
              {region && (
                <>
                  <ChevronRight className="size-3 shrink-0" />
                  <Link
                    to="/wiki/region/$region"
                    params={{ region: region.label }}
                    className="inline-flex min-h-11 shrink-0 items-center transition-colors hover:text-foreground hover:underline"
                  >
                    {region.label} 주차장
                  </Link>
                </>
              )}
              {region && district && (
                <>
                  <ChevronRight className="size-3 shrink-0" />
                  <Link
                    to="/wiki/region/$region/$district"
                    params={{ region: region.label, district }}
                    className="inline-flex min-h-11 shrink-0 items-center transition-colors hover:text-foreground hover:underline"
                  >
                    {district}
                  </Link>
                </>
              )}
            </nav>

            <LotHeroSection
              lot={lot}
              fieldSources={lot.fieldSources ?? DEFAULT_FIELD_SOURCES}
              // 즉시 반영된 제보는 라우터를 다시 읽어 그 자리에서 값이 선다 (나무위키식)
              onEdited={() => router.invalidate()}
            />
          </div>

          {/* 리뷰를 모으는 게 이 사이트의 핵심이라 첫 정보 바로 아래에서 묻는다.
              별을 고르기 전에는 질문과 별만 보여 정보 읽기를 막지 않는다. */}
          <section
            id="write-review"
            aria-label="주차 난이도와 내 평가"
            className="flex scroll-mt-20 flex-col gap-3"
          >
            <p className="m-0 flex flex-wrap items-baseline gap-x-2 break-keep">
              <span className="text-[14px] text-ink-2">주차 난이도</span>
              <span className="text-[18px] font-extrabold text-ink">{ease}</span>
            </p>
            <ReviewForm
              parkingLotId={lot.id}
              onSubmitted={() => {
                setReviewKey((k) => k + 1)
                router.invalidate()
              }}
            />
          </section>

          <LotLocationSection
            lot={lot}
            visitCheck={visitCheck}
            notes={savedNotes}
            difficultyNotes={difficultyNotes}
          />

          {(tabCounts.reviews > 0 || reviews.length > 0 || reviewKey > 0) && (
            <ReviewSection
              list
              lotId={lot.id}
              count={tabCounts.reviews}
              initialReviews={reviews}
              refreshKey={reviewKey}
              onRefreshCount={() => router.invalidate()}
              viewAllSlug={slug}
            />
          )}

          {verifiedGuide ? (
            <VerifiedParkingGuideSection guide={verifiedGuide} />
          ) : (
            <StayFeeSection lot={lot} />
          )}

          <LotFacilitySummarySection
            lot={lot}
            verifiedGuide={verifiedGuide}
            fieldSources={lot.fieldSources ?? DEFAULT_FIELD_SOURCES}
          />

          <RelatedParkingLotsSection lot={lot} lots={relatedLots} tinted={!hasFeeBand} />

          <DestinationsForLotSection items={destinations} />

          <FaqSection lot={lot} relatedLots={relatedLots} />

          <NearbyPlacesSection places={nearbyPlaces} />
        </div>
      </div>
    </div>
  )
}
