import type { ParkingLot } from '@/types/parking'

/** 근처 다른 주차장의 요금·면수가 복사돼 들어온 곳. 공식 안내와 어긋나 숫자를 모두 버린다 */
const COPIED_LOT_IDS = new Set(['KA-25766279'])

/** 추가 요금 한 단위가 이보다 비싸면 원본 오류다. 10분에 4,001,300원 같은 행이 3곳 있다 (2026-12-23 실측) */
const MAX_EXTRA_FEE = 50_000

export function hasCopiedValues(lotId: string): boolean {
  return COPIED_LOT_IDS.has(lotId)
}

/** 원본에서 읽은 요금 중 믿을 수 없는 값을 비운다. 화면과 공유 이미지가 같은 규칙을 쓴다 */
export function dropUnreliablePricing(
  lotId: string,
  pricing: ParkingLot['pricing'],
): ParkingLot['pricing'] {
  if (hasCopiedValues(lotId)) {
    return { isFree: false, baseTime: 0, baseFee: 0, extraTime: 0, extraFee: 0 }
  }
  return pricing.extraFee > MAX_EXTRA_FEE ? { ...pricing, extraTime: 0, extraFee: 0 } : pricing
}
