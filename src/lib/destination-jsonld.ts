/**
 * 목적지 페이지(/near/{목적지}) 구조화 데이터 (#166)
 *
 * Place(목적지) + ItemList(주차장 N곳) + BreadcrumbList.
 * AggregateRating 은 내보내지 않는다 — 목적지에 대한 평점을 우리는 갖고 있지 않다.
 */
import type { Destination, DestinationLot } from '@/types/parking'
import { getEvidencedScore } from './geo-utils'
import { getDestinationOgImageUrl } from './og-image'
import { getParkingCanonicalUrl } from './parking-jsonld'

/** 화면에 처음 펼쳐 두는 수와 맞춘다. 200곳을 모두 실으면 HTML 만 무거워진다 */
const MAX_LIST_ITEMS = 20

const SITE_URL = 'https://easy-parking.xyz'

export function getDestinationCanonicalUrl(dest: Pick<Destination, 'slug'>): string {
  return `${SITE_URL}/near/${encodeURI(dest.slug)}`
}

/**
 * <title>. 검색어 "○○ 근처 주차장" 으로 시작해 요금 비교·무료·초보 추천·연도를 붙인다.
 * "석촌역 근처 주차장 11곳 요금 비교 · 무료 7곳 · 초보 추천 2곳 (2026) | 쉬운주차장"
 */
export function buildDestinationTitle(dest: Destination, easyCount: number): string {
  const parts = [`${dest.name} 근처 주차장 ${dest.lotCount}곳 요금 비교`]
  if (dest.freeCount > 0) parts.push(`무료 ${dest.freeCount}곳`)
  if (easyCount > 0) parts.push(`초보 추천 ${easyCount}곳`)
  return `${parts.join(' · ')} (2026) | 쉬운주차장`
}

export function buildDestinationDescription(dest: Destination, lots: DestinationLot[]): string {
  const nearest = lots[0]
  const hasScore = lots.some((dl) => getEvidencedScore(dl.lot.difficulty) !== null)
  const head = `${dest.name} 반경 1km 주차장 ${dest.lotCount}곳의 요금·면수${hasScore ? '·난이도' : ''} 비교.`
  const near = nearest ? ` 가장 가까운 곳은 ${nearest.lot.name}(직선 ${nearest.distanceM}m).` : ''
  const free = dest.freeCount > 0 ? ` 무료 ${dest.freeCount}곳.` : ''
  return `${head}${near}${free}`
}

export function buildDestinationJsonLd(dest: Destination, lots: DestinationLot[]) {
  const listed = lots.slice(0, MAX_LIST_ITEMS)
  const url = getDestinationCanonicalUrl(dest)
  const place = {
    '@context': 'https://schema.org',
    '@type': dest.category === 'station' ? 'TrainStation' : 'Place',
    '@id': `${url}#place`,
    name: dest.name,
    url,
    image: getDestinationOgImageUrl(dest.id),
    geo: { '@type': 'GeoCoordinates', latitude: dest.lat, longitude: dest.lng },
    ...(dest.address ? { address: dest.address } : {}),
  }
  const list = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: `${dest.name} 근처 주차장`,
    numberOfItems: listed.length,
    itemListOrder: 'https://schema.org/ItemListOrderAscending',
    itemListElement: listed.map((dl) => ({
      '@type': 'ListItem',
      position: dl.rank,
      item: {
        '@type': 'ParkingFacility',
        name: dl.lot.name,
        url: getParkingCanonicalUrl(dl.lot),
        geo: { '@type': 'GeoCoordinates', latitude: dl.lot.lat, longitude: dl.lot.lng },
      },
    })),
  }
  return { place, list }
}

export function buildDestinationBreadcrumbJsonLd(dest: Destination) {
  const items = [
    { name: '목적지별 주차장', url: `${SITE_URL}/near` },
    { name: `${dest.name} 근처 주차장`, url: getDestinationCanonicalUrl(dest) },
  ]
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: item.name,
      item: item.url,
    })),
  }
}
