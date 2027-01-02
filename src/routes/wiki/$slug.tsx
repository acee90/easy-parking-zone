import { createFileRoute, Link, notFound, Outlet, redirect } from '@tanstack/react-router'
import { isUnconfirmedFree } from '@/lib/free-parking'
import { getEvidencedScore, MIN_BADGE_REVIEWS } from '@/lib/geo-utils'
import { DEFAULT_FIELD_SOURCES, stripUnverifiedEdits } from '@/lib/lot-field-groups'
import { getParkingOgImageUrl } from '@/lib/og-image'
import { formatPricing, formatTotalSpaces } from '@/lib/parking-display'
import { buildParkingDetailTitle, getParkingCanonicalUrl } from '@/lib/parking-jsonld'
import { getParkingVisitCheck } from '@/lib/parking-visit-checks'
import { shouldIndexParkingDetail } from '@/lib/seo-indexing'
import { SITE_SEO_NAME } from '@/lib/site'
import { makeParkingSlug, parseIdFromSlug } from '@/lib/slug'
import { getVerifiedParkingGuide } from '@/lib/verified-parking-guides'
import { fetchDestinationsForLot } from '@/server/destinations'
import {
  fetchNearbyPlaces,
  fetchParkingDetail,
  fetchRelatedParkingLots,
  fetchTabCounts,
  resolveLotRedirect,
} from '@/server/parking'
import { fetchUserReviews } from '@/server/reviews'

export const Route = createFileRoute('/wiki/$slug')({
  loader: async ({ params }) => {
    const id = parseIdFromSlug(params.slug)
    if (!id) throw notFound()
    const lot = await fetchParkingDetail({ data: { id } })
    if (!lot) {
      // 중복 병합으로 흡수된 lot 이면 남은 주차장으로 영구 이동 (A-4)
      const target = await resolveLotRedirect({ data: { id } })
      if (target) {
        throw redirect({
          to: '/wiki/$slug',
          params: { slug: makeParkingSlug(target.name, target.id) },
          statusCode: 301,
        })
      }
      throw notFound()
    }
    const canonicalSlug = makeParkingSlug(lot.name, lot.id)
    if (params.slug !== canonicalSlug) {
      throw redirect({
        to: '/wiki/$slug',
        params: { slug: canonicalSlug },
        statusCode: 301,
      })
    }
    const [nearbyPlaces, reviews, tabCounts, relatedLots, destinations] = await Promise.all([
      fetchNearbyPlaces({ data: { parkingLotId: id } }),
      fetchUserReviews({ data: { parkingLotId: id, limit: 7 } }),
      fetchTabCounts({ data: { parkingLotId: id } }),
      fetchRelatedParkingLots({
        data: {
          lat: lot.lat,
          lng: lot.lng,
          address: lot.address,
          excludeId: lot.id,
          limit: 8,
        },
      }),
      // 이 주차장이 속한 목적지 페이지 (#166). 발행된 목적지가 없으면 빈 배열
      // 테이블이 아직 없는 환경(마이그레이션 전)에서도 상세페이지가 죽으면 안 된다 — 블록만 비운다
      fetchDestinationsForLot({ data: { parkingLotId: id } }).catch(() => []),
    ])
    return {
      lot,
      nearbyPlaces,
      reviews,
      tabCounts,
      relatedLots,
      destinations,
    }
  },
  head: ({ loaderData }) => {
    const lot = loaderData?.lot
    if (!lot) return {}
    const tabCounts = loaderData?.tabCounts
    // 확인하지 않은 제보만으로 색인 허용 여부가 바뀌지 않도록 한다.
    const shouldIndex = shouldIndexParkingDetail(
      stripUnverifiedEdits(lot, lot.fieldSources ?? DEFAULT_FIELD_SOURCES),
      tabCounts,
    )
    const robotsContent = shouldIndex
      ? 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1'
      : 'noindex, follow, max-image-preview:large'
    const canonicalUrl = getParkingCanonicalUrl(lot)
    const ogImageUrl = getParkingOgImageUrl(lot.id)
    const ogImageAlt = `${lot.name} 위치·요금·운영시간 요약`
    const guide = getVerifiedParkingGuide(lot.id)
    const visitCheck = getParkingVisitCheck(lot.id)
    const title = buildParkingDetailTitle(lot, { guide, visitCheck })
    // 요금 표기는 `formatPricing` 하나만 쓴다. 여기서 문자열을 따로 만들던 탓에
    // 요금표가 없는 곳(2026-09-04 실측 1,807곳)에 **"기본 0분 0원"** 이 나갔다.
    // 공짜처럼 읽히는 문구가 검색 결과 설명에 그대로 노출됐고, 화면은 같은 곳을
    // "정보 없음"으로 그리고 있어 둘이 어긋나 있었다.
    // (기본요금 0원은 정보 없음이 아니라 "최초 N분 무료" 정책이다 — 백화점·마트 등.)
    const pricing = formatPricing(lot.pricing)
    // 모르는 값은 설명에서 뺀다. 화면은 칸을 비우지 않고 "정보 없음"을 남기지만,
    // 검색 결과 설명은 길이가 한정돼 있어 없는 정보를 적을 자리가 아깝다.
    const pricingDesc = pricing.isUnknown || isUnconfirmedFree(lot) ? null : pricing.primary
    // 리뷰 한두 건으로 만든 점수는 화면에서도 앞세우지 않는다
    const score =
      (tabCounts?.realReviews ?? 0) >= MIN_BADGE_REVIEWS ? getEvidencedScore(lot.difficulty) : null
    const facts = [
      score !== null ? `쉬움 점수 ${score.toFixed(1)}` : null,
      pricingDesc,
      formatTotalSpaces(lot.totalSpaces),
    ]
      .filter((v) => v !== null)
      .join(', ')
    const curationPrefix =
      lot.curationTag === 'hell'
        ? '헬난이도 주차장. '
        : lot.curationTag === 'easy'
          ? '초보 추천 주차장. '
          : ''
    // 시드 후기는 검색 설명에서 실사용자 리뷰처럼 세지 않는다. 공식 안내를 확인한
    // 주차장은 확인한 요금·이용 조건과 출처 시점을 앞세운다.
    const realReviews = tabCounts?.realReviews ?? 0
    const reviewDesc = realReviews > 0 ? ` 실제 이용자 후기 ${realReviews}개.` : ''
    const desc = guide
      ? `${lot.name} (${lot.address}). ${guide.summary} 운영사 공식 안내 ${guide.checkedAt} 확인.${reviewDesc}`
      : visitCheck
        ? `${lot.name} (${lot.address}). ${visitCheck.advice}${reviewDesc}`
        : `${curationPrefix}${lot.name} (${lot.address})${facts ? ` ${facts}` : ''}.${reviewDesc}`

    // canonical/JSON-LD는 TanStack Start head API의 links/scripts가 SSR HTML에
    // 직렬화되지 않아 $slug.index.tsx에서 React 19 metadata hoisting으로 직접 렌더한다.
    return {
      meta: [
        { title },
        { name: 'description', content: desc },
        { name: 'robots', content: robotsContent },
        { property: 'og:title', content: title },
        { property: 'og:description', content: desc },
        { property: 'og:type', content: 'article' },
        { property: 'og:url', content: canonicalUrl },
        { property: 'og:image', content: ogImageUrl },
        { property: 'og:image:width', content: '1200' },
        { property: 'og:image:height', content: '630' },
        { property: 'og:image:alt', content: ogImageAlt },
        { property: 'og:site_name', content: SITE_SEO_NAME },
        { name: 'twitter:card', content: 'summary_large_image' },
        { name: 'twitter:title', content: title },
        { name: 'twitter:description', content: desc },
        { name: 'twitter:image', content: ogImageUrl },
      ],
    }
  },
  notFoundComponent: () => (
    <div className="min-h-screen flex flex-col items-center justify-center gap-4">
      <h1 className="text-2xl font-bold">주차장을 찾을 수 없습니다</h1>
      <Link to="/wiki" className="text-primary underline">
        전국 주차장 둘러보기
      </Link>
    </div>
  ),
  component: WikiDetailPageLayout,
})

function WikiDetailPageLayout() {
  return (
    <div className="min-h-screen bg-white">
      <Outlet />
    </div>
  )
}
