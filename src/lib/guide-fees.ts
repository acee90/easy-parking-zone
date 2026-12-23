import type { EditorialGuide } from '@/lib/editorial-guides'
import { isConfirmedFree } from '@/lib/free-parking'
import { type HourlyFee, hourlyFee } from '@/lib/near/hourly-fee'
import { estimateLotFee, getVerifiedParkingGuide } from '@/lib/verified-parking-guides'
import type { DestinationLot } from '@/types/parking'

export const GUIDE_HOURS = [1, 2, 4] as const

export interface GuideFeeRow {
  dl: DestinationLot
  /** GUIDE_HOURS 순서의 할인 전 요금(원). 계산할 수 없는 칸은 null */
  fees: (number | null)[]
}

/**
 * 가이드에 쓰는 1시간 요금. 공공데이터의 「무료」는 가이드 본문에서 현장 확인을 권하므로 무료라고 단언하지 않는다.
 */
export function guideHourlyFee({ lot }: DestinationLot): HourlyFee {
  const fee = hourlyFee(lot)
  if (isConfirmedFree(lot) && !getVerifiedParkingGuide(lot.id)) {
    return { fee: null, text: '무료 표기', detail: '이용 조건 확인' }
  }
  return fee
}

/** 숫자를 믿을 수 없는 곳은 요금과 면수를 지워 지도·카드·막대 어디에도 나오지 않게 한다 */
export function hideUnreliable(dl: DestinationLot): DestinationLot {
  const pricing = { isFree: false, baseTime: 0, baseFee: 0, extraTime: 0, extraFee: 0 }
  return { ...dl, lot: { ...dl.lot, totalSpaces: 0, pricing } }
}

/** 1·2·4시간 요금. 1시간 요금을 믿을 수 없는 곳은 나머지도 계산하지 않는다 */
export function guideFees(dl: DestinationLot): (number | null)[] {
  if (guideHourlyFee(dl).fee === null) return GUIDE_HOURS.map(() => null)
  return GUIDE_HOURS.map((h) => estimateLotFee(dl.lot, h * 60))
}

/** 요금 막대에 그릴 곳(1시간 요금이 싼 순)과, 계산할 수 없어 글로만 적을 곳 */
export function splitFeeRows(lots: DestinationLot[]): {
  rows: GuideFeeRow[]
  unknown: DestinationLot[]
} {
  const all = lots.map((dl) => ({ dl, fees: guideFees(dl) }))
  return {
    rows: all
      .filter((r) => r.fees[0] !== null)
      .sort(
        (a, b) => (a.fees[0] as number) - (b.fees[0] as number) || a.dl.distanceM - b.dl.distanceM,
      ),
    unknown: all.filter((r) => r.fees[0] === null).map((r) => r.dl),
  }
}

export type QuickRole = 'near' | 'short' | 'long'

export interface QuickPick {
  dl: DestinationLot
  roles: QuickRole[]
  /** 더 가까운 곳이 있지만 요금을 몰라 뺐는가 */
  nearerUnpriced: boolean
  fee1h: number
  fee4h: number | null
}

/**
 * 첫 화면 추천 카드: 가장 가까운 곳, 1시간이 가장 싼 곳, 4시간이 가장 싼 곳.
 * 문구와 숫자가 어긋나지 않게 손으로 고르지 않고 데이터에서 뽑는다. 한 곳이 여러 역할이면 카드 하나로 합친다.
 * 요금을 모르는 곳과, 건물 이용객용일 수 있는 부설 주차장은 뺀다.
 */
export function quickPicks(lots: DestinationLot[]): QuickPick[] {
  const known = lots
    .filter(({ lot }) => lot.type !== '부설')
    .map((dl) => ({ dl, fees: guideFees(dl) }))
    .filter((r) => r.fees[0] !== null && r.fees[0] > 0)
    .sort((a, b) => a.dl.distanceM - b.dl.distanceM)
  if (known.length === 0) return []
  const nearerUnpriced = lots.some((dl) => dl.distanceM < known[0].dl.distanceM)
  const cheapest = (index: number) =>
    known
      .filter((r) => r.fees[index] !== null)
      .reduce<(typeof known)[number] | null>(
        (best, r) =>
          best === null || (r.fees[index] as number) < (best.fees[index] as number) ? r : best,
        null,
      )
  const found: [QuickRole, (typeof known)[number] | null][] = [
    ['near', known[0]],
    ['short', cheapest(0)],
    ['long', cheapest(2)],
  ]
  const result: QuickPick[] = []
  for (const [role, row] of found) {
    if (!row) continue
    const same = result.find((q) => q.dl.lot.id === row.dl.lot.id)
    if (same) same.roles.push(role)
    else
      result.push({
        dl: row.dl,
        roles: [role],
        nearerUnpriced: role === 'near' && nearerUnpriced,
        fee1h: row.fees[0] as number,
        fee4h: row.fees[2],
      })
  }
  return result
}

/** 목적지를 가운데 둔 1km 분포 좌표. x 는 동쪽, y 는 아래쪽이 +다 (SVG 방향) */
export function toMapDots(
  guides: Pick<EditorialGuide, 'slug' | 'destinationId' | 'comparisonLotIds'>[],
  places: { id: string; lat: number; lng: number }[],
  lots: { id: string; lat: number; lng: number }[],
): Record<string, [number, number][]> {
  const placeById = new Map(places.map((p) => [p.id, p]))
  const lotById = new Map(lots.map((l) => [l.id, l]))
  const result: Record<string, [number, number][]> = {}
  for (const guide of guides) {
    const place = placeById.get(guide.destinationId)
    if (!place) continue
    const kmPerLng = 111.32 * Math.cos((place.lat * Math.PI) / 180)
    result[guide.slug] = guide.comparisonLotIds.flatMap((id): [number, number][] => {
      const lot = lotById.get(id)
      if (!lot) return []
      const x = (lot.lng - place.lng) * kmPerLng
      const y = (place.lat - lot.lat) * 110.57
      return Math.hypot(x, y) <= 1.05 ? [[Number(x.toFixed(3)), Number(y.toFixed(3))]] : []
    })
  }
  return result
}
