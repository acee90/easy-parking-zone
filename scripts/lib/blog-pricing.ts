import { getVerifiedParkingGuide } from '../../src/lib/verified-parking-guides'

const FEE_COLUMNS = ['base_time', 'base_fee', 'extra_time', 'extra_fee', 'daily_max'] as const
type BlogPricing = Record<(typeof FEE_COLUMNS)[number] | 'is_free', number | null>

/** 구매 할인·무료 쿠폰은 notes에 남긴다. 블로그 추출만으로 종일 무료를 확정하지 않는다. */
export function blogPricingAssignments(id: string, info: BlogPricing): string[] {
  if (getVerifiedParkingGuide(id) || info.is_free === 1) return []
  const sets: string[] = []
  for (const column of FEE_COLUMNS) {
    const value = info[column]
    if (value !== null && Number.isSafeInteger(value) && value >= 0) sets.push(`${column} = ${value}`)
  }
  if (info.is_free === 0 || [info.base_fee, info.extra_fee, info.daily_max].some((n) => n !== null && n > 0)) {
    sets.push('is_free = 0')
  }
  return sets
}
