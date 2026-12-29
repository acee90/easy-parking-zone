import { getParkingVisitCheck } from '@/lib/parking-visit-checks'
import { hasConfirmedSearchTraffic } from '@/lib/search-traffic-lots'
import { getVerifiedParkingGuide } from '@/lib/verified-parking-guides'
import type { ParkingLot } from '@/types/parking'

export const MIN_EDITORIAL_LENGTH = 10
export const MIN_DETAIL_SIGNALS = 3

export interface ParkingTabCounts {
  reviews: number
}

function hasText(value: string | undefined | null) {
  return Boolean(value?.trim())
}

function hasMeaningfulText(value: string | undefined | null, minLength = MIN_EDITORIAL_LENGTH) {
  return (value?.trim().length ?? 0) >= minLength
}

function hasKnownTime(value: string | undefined | null) {
  if (!hasText(value)) return false
  return !['00:00', '0:00', '정보없음', '-'].includes(value?.trim() ?? '')
}

function hasKnownOperatingHours(lot: ParkingLot) {
  const { weekday, saturday, holiday } = lot.operatingHours
  return [
    weekday.start,
    weekday.end,
    saturday.start,
    saturday.end,
    holiday.start,
    holiday.end,
  ].some(hasKnownTime)
}

function hasKnownPricing(lot: ParkingLot) {
  const { pricing } = lot
  return (
    pricing.isFree ||
    pricing.baseTime > 0 ||
    pricing.baseFee > 0 ||
    pricing.extraTime > 0 ||
    pricing.extraFee > 0 ||
    pricing.dailyMax !== undefined ||
    pricing.monthlyPass !== undefined
  )
}

function hasKnownDifficulty(lot: ParkingLot) {
  return (
    lot.difficulty.reviewCount > 0 ||
    (lot.difficulty.score !== null &&
      lot.difficulty.reliability !== undefined &&
      lot.difficulty.reliability !== 'none')
  )
}

export function getParkingDetailSeoSignalCount(lot: ParkingLot) {
  const signals = [
    lot.totalSpaces > 0,
    hasKnownOperatingHours(lot),
    hasKnownPricing(lot),
    hasText(lot.phone),
    hasText(lot.paymentMethods),
    hasMeaningfulText(lot.notes),
    hasKnownDifficulty(lot),
    hasText(lot.verifiedSource),
    (lot.poiTags?.length ?? 0) > 0,
  ]

  return signals.filter(Boolean).length
}

export function hasParkingDetailEditorialContent(lot: ParkingLot) {
  return Boolean(
    hasMeaningfulText(lot.curationReason) ||
      hasMeaningfulText(lot.aiSummary) ||
      hasMeaningfulText(lot.aiTipPricing) ||
      hasMeaningfulText(lot.aiTipVisit) ||
      hasMeaningfulText(lot.aiTipAlternative),
  )
}

/**
 * 요금·운영시간·면수·전화번호를 모두 아는 곳.
 * 조건을 바꾸면 사이트맵 후보(`SITEMAP_LOT_SQL`)도 같이 바꾼다.
 */
export function hasCompleteBasicInfo(lot: ParkingLot) {
  return (
    lot.pricing.baseFee > 0 &&
    hasKnownOperatingHours(lot) &&
    lot.totalSpaces > 0 &&
    hasText(lot.phone)
  )
}

export function shouldIndexParkingDetail(lot: ParkingLot, tabCounts: ParkingTabCounts | undefined) {
  const reviewCount = tabCounts?.reviews ?? 0

  if (reviewCount > 0) return true
  if (
    getVerifiedParkingGuide(lot.id) ||
    getParkingVisitCheck(lot.id) ||
    hasConfirmedSearchTraffic(lot.id) ||
    hasParkingDetailEditorialContent(lot) ||
    hasCompleteBasicInfo(lot)
  ) {
    return true
  }

  return false
}
