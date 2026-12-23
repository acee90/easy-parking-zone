import { isConfirmedFree, isUnconfirmedFree } from '@/lib/free-parking'
import { estimateLotFee, getVerifiedParkingGuide } from '@/lib/verified-parking-guides'
import type { ParkingLot } from '@/types/parking'

export interface HourlyFee {
  /** 1시간 요금(원). 계산할 수 없으면 null 이고, 정렬에서 뒤로 간다 */
  fee: number | null
  /** 크게 보여 줄 값 */
  text: string
  /** 값만으로는 모르는 조건. 없으면 생략한다 */
  detail?: string
}

const won = (n: number) => `${n.toLocaleString('ko-KR')}원`

/**
 * 역 페이지에서 여러 곳을 견주는 기준은 1시간 요금 하나다.
 * 2시간부터는 추가 요금을 모르는 곳이 많아 21%만 계산된다(2026-12-23 실측). 그래서 시간 선택을 두지 않는다.
 */
export function hourlyFee(lot: ParkingLot): HourlyFee {
  if (isUnconfirmedFree(lot)) return { fee: null, text: '무료 표기', detail: '이용 조건 확인' }
  if (isConfirmedFree(lot)) return { fee: 0, text: '무료' }

  const guide = getVerifiedParkingGuide(lot.id)
  const { isFree, baseTime, baseFee, extraTime, extraFee, dailyMax } = guide?.pricing ?? lot.pricing
  // 무료 표시와 요금표가 함께 있으면 어느 쪽이 맞는지 모른다
  if (isFree || !(baseTime > 0)) return { fee: null, text: '요금 정보 없음' }

  const base = baseFee > 0 ? `${baseTime}분 ${won(baseFee)}` : `최초 ${baseTime}분 무료`
  const hasExtra = extraTime > 0 && extraFee > 0
  const fee = estimateLotFee(lot, 60)
  // 처음 구간만 무료이고 그다음 요금을 모르는 곳을 0원으로 앞세우지 않는다
  if (fee === null || (fee === 0 && !hasExtra)) {
    return { fee: null, text: base, detail: '이후 요금 정보 없음' }
  }

  const parts: string[] = []
  if (guide?.freeExitMinutes) parts.push(`${guide.freeExitMinutes}분 이내 출차 무료`)
  if (baseTime !== 60 || hasExtra) {
    parts.push(hasExtra ? `${base}, 이후 ${extraTime}분마다 ${won(extraFee)}` : base)
  }
  if (dailyMax && dailyMax > 0) parts.push(`하루 최대 ${won(dailyMax)}`)
  return { fee, text: won(fee), detail: parts.join(' · ') || undefined }
}

/** 1시간 요금을 아는 곳들의 중간값. 3곳 미만이면 대표값이라 할 수 없어 null */
export function medianHourlyFee(lots: ParkingLot[]): { fee: number; count: number } | null {
  const fees = lots
    .map((lot) => hourlyFee(lot).fee)
    .filter((fee): fee is number => fee !== null && fee > 0)
    .sort((a, b) => a - b)
  if (fees.length < 3) return null
  const mid = Math.floor(fees.length / 2)
  const fee = fees.length % 2 ? fees[mid] : (fees[mid - 1] + fees[mid]) / 2
  return { fee: Math.round(fee / 10) * 10, count: fees.length }
}

/** 노상인가. 모두의주차장 자료는 노상 공영도 「부설」로 들어와 이름까지 본다 */
export function isStreetParking(lot: Pick<ParkingLot, 'name' | 'type'>): boolean {
  return lot.type === '노상' || /노상/.test(lot.name)
}

/** 기계식인가. 이름이나 비고에 적힌 곳만 안다. 「구기계식」은 지금 기계식이 아닌 곳이라 뺀다 */
export function isMechanicalParking(lot: Pick<ParkingLot, 'name' | 'notes'>): boolean {
  return /(^|[^구])기계식|주차타워/.test(`${lot.name} ${lot.notes ?? ''}`)
}
