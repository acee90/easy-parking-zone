import { formatPricing, pricingLabel } from '@/lib/parking-display'
import { isAllDayFree } from '@/lib/parking-fee'
import { getVerifiedParkingGuide } from '@/lib/verified-parking-guides'
import type { ParkingLot } from '@/types/parking'

/**
 * 무료라고 단언해도 되는 곳인가.
 *
 * 공공데이터(숫자로 시작하는 id)가 무료로 밝힌 노상·노외 주차장과 공식 안내를 확인한 곳만 해당한다.
 * 지도 서비스에서 가져온 무료 표기는 방문객 한정이거나 요금이 빠진 경우가 섞여 있고
 * (모두의주차장 무료 4,310곳에 도심 노상 공영이 들어 있다), 부설은 이용객 전용일 수 있다.
 * 이런 곳은 「무료 표기 · 이용 조건 확인」으로 보여 준다. SQL 짝은 CONFIRMED_FREE_SQL.
 */
export function isConfirmedFree(lot: Pick<ParkingLot, 'id' | 'type' | 'pricing'>): boolean {
  const guide = getVerifiedParkingGuide(lot.id)
  if (guide) return isAllDayFree(guide.pricing)
  return isAllDayFree(lot.pricing) && /^\d/.test(lot.id) && lot.type !== '부설'
}

/** 무료로 표기돼 있지만 조건을 확인하지 못한 곳 */
export function isUnconfirmedFree(lot: Pick<ParkingLot, 'id' | 'type' | 'pricing'>): boolean {
  return (
    !isConfirmedFree(lot) && isAllDayFree(getVerifiedParkingGuide(lot.id)?.pricing ?? lot.pricing)
  )
}

type LotFee = Pick<ParkingLot, 'id' | 'type' | 'pricing'>

/** 목록·알약에 붙이는 요금 구분 */
export function lotFeeLabel(lot: LotFee): '무료' | '무료 표기' | '유료' | null {
  if (isUnconfirmedFree(lot)) return '무료 표기'
  return pricingLabel(getVerifiedParkingGuide(lot.id)?.pricing ?? lot.pricing)
}

/** 요금 문구. 조건을 모르는 무료 표기를 「무료」라고 단언하지 않는다 */
export function formatLotPricing(lot: LotFee): ReturnType<typeof formatPricing> {
  if (isUnconfirmedFree(lot)) return { primary: '무료 표기 · 이용 조건 확인', isUnknown: false }
  return formatPricing(getVerifiedParkingGuide(lot.id)?.pricing ?? lot.pricing)
}
