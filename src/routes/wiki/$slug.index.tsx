import { createFileRoute, getRouteApi, Link, useRouter } from '@tanstack/react-router'
import { ChevronRight } from 'lucide-react'
import { ParkingReputationSections } from '@/components/ParkingReputationSections'
import { ReviewForm } from '@/components/parking-reputation/ReviewForm'
import { AlternativeLotsSection } from '@/components/wiki/AlternativeLotsSection'
import { DestinationsForLotSection } from '@/components/wiki/DestinationsForLotSection'
import { FaqSection } from '@/components/wiki/FaqSection'
import { FeeCalculatorSection } from '@/components/wiki/FeeCalculatorSection'
import { LotFacilitySummarySection } from '@/components/wiki/LotFacilitySummarySection'
import { LotHeroSection } from '@/components/wiki/LotHeroSection'
import { LotLocationSection } from '@/components/wiki/LotLocationSection'
import { NearbyPlacesSection } from '@/components/wiki/NearbyPlacesSection'
import { RelatedParkingLotsSection } from '@/components/wiki/RelatedParkingLotsSection'
import { StoredDifficultyNotesSection } from '@/components/wiki/StoredDifficultyNotesSection'
import { VerifiedParkingGuideSection } from '@/components/wiki/VerifiedParkingGuideSection'
import { isConfirmedFree } from '@/lib/free-parking'
import { DEFAULT_FIELD_SOURCES, stripUnverifiedEdits } from '@/lib/lot-field-groups'
import {
  buildBreadcrumbJsonLd,
  buildParkingFaqJsonLd,
  buildParkingLotJsonLd,
  getParkingCanonicalUrl,
} from '@/lib/parking-jsonld'
import { getRegionForAddress } from '@/lib/parking-regions'
import { getParkingVisitCheck } from '@/lib/parking-visit-checks'
import { makeParkingSlug } from '@/lib/slug'
import { getStoredDifficultyNotes } from '@/lib/stored-difficulty-notes'
import { getVerifiedParkingGuide } from '@/lib/verified-parking-guides'

const parentRoute = getRouteApi('/wiki/$slug')

export const Route = createFileRoute('/wiki/$slug/')({
  component: WikiDetailPage,
})

function WikiDetailPage() {
  const { lot, nearbyPlaces, reviews, tabCounts, relatedLots, destinations } =
    parentRoute.useLoaderData()

  const router = useRouter()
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
  const breadcrumbJsonLd = buildBreadcrumbJsonLd(lot, region)
  const hasRealReviews = (tabCounts.realReviews ?? 0) > 0 || reviews.length > 0
  const showFeeCalculator = !verifiedGuide && !lot.pricing.isFree

  const reputationSection = (
    <ParkingReputationSections
      lotId={lot.id}
      expanded
      // 흰 시트 위 흰 카드는 경계가 안 보인다 (디자인 규칙 §8)
      bordered
      // 작성 폼은 히어로 바로 아래에 따로 있다
      sections={['reviews']}
      initialReviews={reviews}
      initialTabCounts={tabCounts}
      viewAllSlug={slug}
    />
  )

  const facilitySection = (
    <LotFacilitySummarySection
      lot={lot}
      verifiedGuide={verifiedGuide}
      fieldSources={lot.fieldSources ?? DEFAULT_FIELD_SOURCES}
    />
  )

  const locationSection = (
    <LotLocationSection lot={lot} visitTip={verifiedGuide ? undefined : lot.aiTipVisit} />
  )

  const feeCalculatorSection = showFeeCalculator ? <FeeCalculatorSection lot={lot} /> : null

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
      {/* 시안은 밴드로 나뉜 화면이 아니라 위에서 아래로 이어지는 한 장의 문서다.
          섹션 사이 간격(26px)과 헤어라인이 구조를 만들고, 흰 카드는 쓰지 않는다. */}
      {/* 상세페이지는 **흰 시트 1장 + 내부 디바이더**다 (디자인 규칙 §4).
          섹션마다 카드를 씌우거나 회색 면을 깔지 않는다 — 시트 안의 시트가 되고(§5),
          회색 위 본문은 읽기 어렵다(§2, 회색 필은 인풋 전용). */}
      <div className="mx-auto max-w-[900px] px-4 py-5 text-[15px] leading-[1.65] md:px-5 md:py-6">
        <div className="flex flex-col divide-y divide-zinc-100 rounded-[10px] bg-white [&>*]:px-4 [&>*]:py-5 md:[&>*]:px-6">
          <div className="flex flex-col gap-4">
            <nav
              aria-label="breadcrumb"
              className="mb-4 flex flex-wrap items-center gap-1 text-xs text-muted-foreground"
            >
              <Link to="/wiki" className="transition-colors hover:text-foreground hover:underline">
                둘러보기
              </Link>
              {region && (
                <>
                  <ChevronRight className="size-3 shrink-0" />
                  <Link
                    to="/wiki/region/$region"
                    params={{ region: region.label }}
                    className="transition-colors hover:text-foreground hover:underline"
                  >
                    {region.label} 주차장
                  </Link>
                </>
              )}
              <ChevronRight className="size-3 shrink-0" />
              <span className="font-medium text-foreground">{lot.name}</span>
            </nav>

            {/* 이름·주소·핵심 지표를 한 줄로 편다.
              지도는 아래 「위치」 섹션으로 내렸다 — 옆에 붙여 두면 이름과 지표가 좁은 칸에 갇힌다. */}
            <LotHeroSection
              lot={lot}
              realReviewCount={tabCounts.realReviews ?? 0}
              fieldSources={lot.fieldSources ?? DEFAULT_FIELD_SOURCES}
              // 즉시 반영된 제보는 라우터를 다시 읽어 그 자리에서 값이 선다 (나무위키식)
              onEdited={() => router.invalidate()}
            />
          </div>

          {/* 리뷰를 모으는 게 이 사이트의 핵심이라 첫 정보 바로 아래에서 묻는다 (2026-12-23).
              별을 고르기 전에는 질문과 별만 보여 정보 읽기를 막지 않는다. */}
          <section id="write-review" aria-label="내 평가 남기기" className="scroll-mt-20">
            <ReviewForm parkingLotId={lot.id} onSubmitted={() => router.invalidate()} />
          </section>

          {/* 페이지 순서(2026-09-04): 요금·점수 히어로 → AI 후기 요약 → 실제 후기 → 일반 정보.
              리뷰가 0건이면 목록을 그리지 않고 기본 정보·시간별 요금표·위치만 보여준다. */}

          {verifiedGuide && <VerifiedParkingGuideSection guide={verifiedGuide} />}

          {difficultyNotes && <StoredDifficultyNotesSection notes={difficultyNotes} />}

          {visitCheck && (
            <section aria-labelledby="visit-check-title">
              <h2 id="visit-check-title" className="text-[17px] font-extrabold text-ink">
                방문 전 확인할 점 · {visitCheck.topic}
              </h2>
              <p className="mt-2">{visitCheck.advice}</p>
              <p className="mt-2 text-xs text-muted-foreground">
                운전자 후기를 참고한 안내입니다. 방문 시간과 현장 상황에 따라 다를 수 있습니다.
              </p>
            </section>
          )}

          {(summary || pricingTip) && (
            <section className="flex flex-col">
              <div className="mb-[11px] flex flex-wrap items-center justify-between gap-2.5">
                <h2 className="m-0 text-[17px] font-extrabold tracking-[-0.015em] text-ink">
                  후기 종합
                </h2>
              </div>
              {summary && (
                // 페이지의 핵심 문단이다. 본문과 같은 크기로 두면 그냥 지나친다.
                <p className="whitespace-pre-line text-[16.5px] leading-[1.8] text-ink">
                  {summary}
                </p>
              )}
              {pricingTip && (
                <div className={`text-[14px] leading-relaxed text-ink-2 ${summary ? 'mt-3' : ''}`}>
                  <span className="mb-0.5 block text-[13px] font-bold text-ink">
                    {isConfirmedFree(lot) ? '요금 팁 (무료)' : '요금 팁'}
                  </span>
                  {pricingTip}
                </div>
              )}
            </section>
          )}

          {hasRealReviews ? (
            <>
              {reputationSection}
              {facilitySection}
              {locationSection}
              {feeCalculatorSection}
            </>
          ) : (
            <>
              {facilitySection}
              {feeCalculatorSection}
              {locationSection}
            </>
          )}

          {/* 주변 주차장 비교표 — 사이드바에서 본문으로 옮겼다.
            loader가 이미 8곳의 요금·면수·좌표를 들고 있어 추가 조회가 없다. */}
          <RelatedParkingLotsSection lot={lot} lots={relatedLots} />

          <AlternativeLotsSection
            items={[]}
            tip={verifiedGuide ? undefined : lot.aiTipAlternative}
          />

          {/* 이 주차장으로 갈 수 있는 곳 — 목적지 페이지(/near)로 올라가는 링크 (#166).
            발행된 목적지가 없으면 스스로 그리지 않는다. */}
          <DestinationsForLotSection items={destinations} />

          {/* 자주 묻는 질문 — 우리가 쓴 문답이라 근거 목록보다 앞에 둔다 */}
          <FaqSection lot={lot} relatedLots={relatedLots} />

          {/* 주변 갈만한 곳 — 사이드바를 없앴다. 시안은 단일 흐름이다 */}
          {nearbyPlaces.length > 0 && <NearbyPlacesSection places={nearbyPlaces} />}
        </div>
      </div>
    </div>
  )
}
