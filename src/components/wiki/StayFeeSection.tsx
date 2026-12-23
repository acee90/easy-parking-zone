import { SectionShell } from '@/components/wiki/SectionShell'
import { type StayFee, StayFeeTable } from '@/components/wiki/StayFeeTable'
import { usageRestriction } from '@/lib/free-parking'
import { hourlyFee } from '@/lib/near/hourly-fee'
import { is24HourRange, isUnsetTimeRange } from '@/lib/parking-display'
import { canEstimateFee, estimateFee, validDailyMax } from '@/lib/parking-fee'
import type { ParkingLot } from '@/types/parking'

const STAYS = [
  { minutes: 30, label: '30분' },
  { minutes: 60, label: '1시간' },
  { minutes: 120, label: '2시간' },
  { minutes: 240, label: '4시간' },
  { minutes: 480, label: '8시간' },
  { minutes: 1440, label: '24시간' },
]

/**
 * 평일 운영시간에서 실제로 댈 수 있는 최대 분. 09:00~18:00 인 곳에 24시간 요금을 적으면 실현할 수 없는 값이다.
 * 운영시간을 모르거나, 24시간이거나, 자정을 넘겨 운영하면 제한하지 않는다.
 */
function maxParkableMinutes(hours: ParkingLot['operatingHours']): number | null {
  if (isUnsetTimeRange(hours.weekday) || is24HourRange(hours.weekday)) return null
  const toMin = (v: string) => {
    const m = v.trim().match(/^(\d{1,2}):(\d{2})$/)
    return m ? Number(m[1]) * 60 + Number(m[2]) : null
  }
  const start = toMin(hours.weekday.start)
  const end = toMin(hours.weekday.end)
  if (start === null || end === null || end <= start) return null
  return end - start
}

/** 요금표에 넣을 줄. 계산할 수 없는 주차장은 빈 배열이다 */
export function stayFeeRows(lot: ParkingLot): StayFee[] {
  if (lot.pricing.isFree || !canEstimateFee(lot.pricing)) return []
  if (usageRestriction(lot) || hourlyFee(lot).fee === null) return []

  const cap = maxParkableMinutes(lot.operatingHours)
  const rows = STAYS.filter((s) => cap === null || s.minutes <= cap).flatMap(
    ({ minutes, label }) => {
      const fee = estimateFee(lot.pricing, minutes)
      return fee === null ? [] : [{ label, fee }]
    },
  )
  return rows.length < 2 ? [] : rows
}

/** 머무는 시간별 요금. 계산할 수 없는 주차장에서는 그리지 않는다 */
export function StayFeeSection({ lot }: { lot: ParkingLot }) {
  const rows = stayFeeRows(lot)
  if (rows.length === 0) return null

  return (
    <SectionShell title="머무는 시간별 요금" tinted>
      <StayFeeTable caption={`${lot.name} 머무는 시간별 예상 요금`} rows={rows} />
      <p className="m-0 mt-3 text-[14px] leading-[1.6] text-muted-foreground">
        {validDailyMax(lot.pricing) !== null ? '' : '하루 최대 요금은 확인하지 못했습니다. '}
        등록된 요금으로 계산한 할인 전 금액입니다. 현장 안내가 우선합니다.
      </p>
    </SectionShell>
  )
}
