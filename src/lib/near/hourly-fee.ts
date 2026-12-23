import { isConfirmedFree, isUnconfirmedFree, usageRestriction } from '@/lib/free-parking'
import { validDailyMax } from '@/lib/parking-fee'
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

const UNKNOWN: HourlyFee = { fee: null, text: '요금 정보 없음' }

/** 이보다 비싸면 원본 오류로 본다. 실제 1시간 최고값은 55,000원이고, 오류 행은 1,200만 원이다 */
const MAX_PLAUSIBLE_FEE = 100_000

const won = (n: number) => `${n.toLocaleString('ko-KR')}원`

/**
 * 역 페이지에서 여러 곳을 견주는 기준은 1시간 요금 하나다.
 * 2시간부터는 추가 요금을 모르는 곳이 많아 21%만 계산된다(2026-12-23 실측). 그래서 시간 선택을 두지 않는다.
 */
export function hourlyFee(lot: ParkingLot): HourlyFee {
  const restriction = usageRestriction(lot)
  if (restriction) return { fee: null, text: restriction }
  if (isUnconfirmedFree(lot)) return { fee: null, text: '무료 표기', detail: '이용 조건 확인' }
  if (isConfirmedFree(lot)) return { fee: 0, text: '무료' }

  const guide = getVerifiedParkingGuide(lot.id)
  const pricing = guide?.pricing ?? lot.pricing
  const { isFree, baseTime, baseFee, extraTime, extraFee } = pricing
  // 무료 표시와 요금표가 함께 있으면 어느 쪽이 맞는지 모른다
  if (isFree || !(baseTime > 0)) return UNKNOWN

  const base = baseFee > 0 ? `${baseTime}분 ${won(baseFee)}` : `최초 ${baseTime}분 무료`
  const hasExtra = extraTime > 0 && extraFee > 0
  const fee = estimateLotFee(lot, 60)
  if (fee !== null && fee > MAX_PLAUSIBLE_FEE) return UNKNOWN
  // 처음 구간만 무료이고 그다음 요금을 모르는 곳을 0원으로 앞세우지 않는다
  if (fee === null || (fee === 0 && !hasExtra)) {
    return { fee: null, text: base, detail: '이후 요금 정보 없음' }
  }

  const parts: string[] = []
  if (guide?.freeExitMinutes) parts.push(`${guide.freeExitMinutes}분 이내 출차 무료`)
  if (baseTime !== 60 || hasExtra) {
    parts.push(hasExtra ? `${base}, 이후 ${extraTime}분마다 ${won(extraFee)}` : base)
  }
  const dailyMax = validDailyMax(pricing)
  if (dailyMax !== null) parts.push(`하루 최대 ${won(dailyMax)}`)
  if (guide?.estimateBasis) parts.push(guide.estimateBasis)
  return { fee, text: won(fee), detail: parts.join(' · ') || undefined }
}

/**
 * 여러 곳 가운데 싼 곳을 고를 때만 쓰는 1시간 환산값. 「30분 400원」처럼 이후 요금을 모르는 곳도
 * 같은 요금이 이어진다고 보고 견준다. 화면에는 이 값을 쓰지 않는다.
 * 무료 표기, 이용 제한, 처음만 무료인 곳은 견줄 수 없어 null 이다.
 */
export function plausibleHourlyRate(lot: ParkingLot): number | null {
  const { fee } = hourlyFee(lot)
  if (fee !== null) return fee
  if (usageRestriction(lot) || isUnconfirmedFree(lot)) return null
  const { isFree, baseTime, baseFee } = getVerifiedParkingGuide(lot.id)?.pricing ?? lot.pricing
  if (isFree || !(baseTime > 0 && baseTime < 60) || !(baseFee > 0)) return null
  const rate = Math.round((baseFee * 60) / baseTime)
  return rate <= MAX_PLAUSIBLE_FEE ? rate : null
}

/** 1시간 요금을 아는 유료 주차장의 중간값. 첫 1시간이 0원인 유료도 센다. 3곳 미만이면 null */
export function medianHourlyFee(lots: ParkingLot[]): { fee: number; count: number } | null {
  const fees = lots
    .filter((lot) => !isConfirmedFree(lot))
    .map((lot) => hourlyFee(lot).fee)
    .filter((fee): fee is number => fee !== null)
    .sort((a, b) => a - b)
  if (fees.length < 3) return null
  const mid = Math.floor(fees.length / 2)
  const fee = fees.length % 2 ? fees[mid] : (fees[mid - 1] + fees[mid]) / 2
  return fee > 0 ? { fee: Math.round(fee / 10) * 10, count: fees.length } : null
}

/** 노상인가. 모두의주차장 자료는 노상 공영도 「부설」로 들어와 이름까지 본다 */
export function isStreetParking(lot: Pick<ParkingLot, 'name' | 'type'>): boolean {
  return lot.type === '노상' || /노상/.test(lot.name)
}

/** 기계식인가. 이름이나 비고에 「기계식」이라고 적힌 곳만 안다. 주차타워는 차를 몰고 오르는 곳도 많다. 「구기계식」은 지금 기계식이 아닌 곳이라 뺀다 */
export function isMechanicalParking(lot: Pick<ParkingLot, 'name' | 'notes'>): boolean {
  return /(^|[^구])기계식/.test(`${lot.name} ${lot.notes ?? ''}`)
}
