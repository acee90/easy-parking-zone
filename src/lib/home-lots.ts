import { usageRestriction } from '@/lib/free-parking'
import { hourlyFee, isStreetParking, plausibleHourlyRate } from '@/lib/near/hourly-fee'
import { makeParkingSlug } from '@/lib/slug'
import { getVerifiedParkingGuide } from '@/lib/verified-parking-guides'
import type { DestinationLot, ParkingLot } from '@/types/parking'

/** 홈 첫 화면에 바로 보여 주는 주차장 한 곳. 화면에 쓰는 값만 담아 보낸다 */
export interface HomeLot {
  id: string
  slug: string
  name: string
  distanceM: number
  walkMinutes: number
  /** 모르면 0 */
  spaces: number
  scene: 'street' | 'open' | 'building'
  feeText: string
  /** 1시간으로 환산한 값. 다른 곳과 견줄 때만 쓴다. 견줄 수 없으면 null */
  hourly: number | null
  /** feeText 가 1시간 요금 금액인가. 「30분 400원」「무료」는 false */
  isHourFee: boolean
  tag?: '가장 가까움' | '자리 많음'
  quote?: { score: number; comment: string }
}

export interface HomeArea {
  lead: HomeLot | null
  /** lead 가 걸어서 5분 안에서 가장 싼 곳인가. 아니면 가깝고 싼 편인 곳이다 */
  leadIsCheapest: boolean
  rows: HomeLot[]
}

const NEAR_MINUTES = 5
const ROOMY_SPACES = 100

export type LotQuotes = Record<string, { score: number; comment: string } | undefined>

/** 고른 주차장에 이용자 후기를 붙인다. 지운 후기가 남지 않게 목록과 따로 캐시한다 */
export function attachQuotes<T extends HomeArea>(area: T, quotes: LotQuotes): T {
  const attach = (lot: HomeLot): HomeLot => ({ ...lot, quote: quotes[lot.id] })
  return { ...area, lead: area.lead && attach(area.lead), rows: area.rows.map(attach) }
}

const FREE = '무료'

/** 첫 1시간은 무료이고 그 뒤로 요금이 붙는 곳을 「0원」이라고 적지 않는다 */
function freePeriodText(lot: ParkingLot): string {
  const minutes = (getVerifiedParkingGuide(lot.id)?.pricing ?? lot.pricing).baseTime
  if (!(minutes >= 60)) return '첫 1시간 무료'
  return minutes % 60 === 0 ? `첫 ${minutes / 60}시간 무료` : `첫 ${minutes}분 무료`
}

function toHomeLot({ lot, distanceM, walkMinutes }: DestinationLot): HomeLot {
  const { fee, text } = hourlyFee(lot)
  const paidLater = fee === 0 && text !== FREE
  return {
    id: lot.id,
    slug: makeParkingSlug(lot.name, lot.id),
    name: lot.name,
    distanceM,
    walkMinutes,
    spaces: lot.totalSpaces,
    scene: isStreetParking(lot)
      ? 'street'
      : lot.type === '부설' || /빌딩|타워|지하/.test(lot.name)
        ? 'building'
        : 'open',
    feeText: paidLater ? freePeriodText(lot) : text,
    hourly: plausibleHourlyRate(lot),
    isHourFee: fee !== null && fee > 0,
  }
}

/**
 * 한 지역에서 먼저 보여 줄 주차장을 고른다. 걸어서 5분 안에서 가장 싼 곳을 크게,
 * 그 아래에 가장 가까운 곳, 자리가 많은 곳, 그다음 가까운 곳을 거리순으로 놓는다.
 * 요금을 견줄 수 있는 곳을 앞세우고, 모자라면 요금을 모르는 가까운 곳으로 채운다.
 */
export function pickHomeArea(lots: DestinationLot[], rowCount: number): HomeArea {
  const all = lots
    // 폐쇄됐거나 월정기·거주자·버스만 대는 곳은 권하지 않는다
    .filter(({ lot }) => usageRestriction(lot) === null)
    .map(toHomeLot)
    .sort((a, b) => a.distanceM - b.distanceM || a.id.localeCompare(b.id))
  const priced = all.filter((lot) => lot.hourly !== null)
  const near = priced.filter((lot) => lot.walkMinutes <= NEAR_MINUTES)
  const cheapest = [...near].sort(
    (a, b) =>
      Number(a.hourly) - Number(b.hourly) ||
      Number(b.feeText === FREE) - Number(a.feeText === FREE) ||
      a.distanceM - b.distanceM,
  )[0]
  const lead = cheapest ?? priced[0] ?? all[0] ?? null

  const roomy = near
    .filter((lot) => lot !== lead && lot.spaces >= ROOMY_SPACES)
    .sort((a, b) => b.spaces - a.spaces)[0]
  const nearest = priced.find((lot) => lot !== lead)
  const picked = new Set([nearest, roomy, ...priced, ...all].filter((lot) => lot && lot !== lead))
  const rows = [...picked]
    .slice(0, rowCount)
    .filter((lot): lot is HomeLot => lot !== undefined)
    .sort((a, b) => a.distanceM - b.distanceM)
    .map((lot): HomeLot => {
      if (lot === all[0]) return { ...lot, tag: '가장 가까움' }
      return lot === roomy ? { ...lot, tag: '자리 많음' } : lot
    })
  // 첫 1시간이 무료인 곳은 오래 두면 순서가 바뀐다. 곁에 있으면 최저라고 하지 않는다
  const freeFirstHour = all.some(
    (lot) =>
      lot.walkMinutes <= NEAR_MINUTES &&
      (/^첫 /.test(lot.feeText) || Number(lot.feeText.match(/^최초 (\d+)분 무료/)?.[1] ?? 0) >= 60),
  )
  const leadIsCheapest = cheapest !== undefined && (cheapest.feeText === FREE || !freeFirstHour)
  return { lead, leadIsCheapest, rows }
}

/** 목록에서만 줄인 이름. 뒤에 붙은 「주차장」을 떼되 「공영」만 남는 이름은 그대로 둔다 */
export function shortLotName(name: string): string {
  const short = name.replace(/\s*주차장$/, '')
  return short.length < 3 || /(민영|공영|노상|무료|전용)$/.test(short) ? name : short
}
