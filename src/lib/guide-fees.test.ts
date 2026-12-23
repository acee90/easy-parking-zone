import { describe, expect, it } from 'vitest'
import type { DestinationLot } from '@/types/parking'
import { hideUnreliable, quickPicks, splitFeeRows, toMapDots } from './guide-fees'

function lot(
  id: string,
  distanceM: number,
  pricing: {
    isFree?: boolean
    baseFee: number
    baseTime?: number
    extraFee: number
    dailyMax?: number
  },
): DestinationLot {
  return {
    lot: {
      id,
      name: id,
      type: '노외',
      totalSpaces: 0,
      difficulty: { score: null, reviewCount: 0 },
      pricing: { isFree: false, baseTime: 30, extraTime: 30, ...pricing },
    },
    distanceM,
    walkMinutes: 1,
  } as unknown as DestinationLot
}

const near = lot('near', 50, { baseFee: 3000, extraFee: 3000 })
const short = lot('short', 300, { baseFee: 500, extraFee: 2000 })
const long = lot('long', 600, { baseFee: 1500, extraFee: 1500, dailyMax: 5000 })
const unknown = lot('unknown', 10, { baseFee: 100, baseTime: 10, extraFee: 0 })

describe('가이드 추천 카드', () => {
  it('가장 가까운 곳, 1시간·4시간이 가장 싼 곳을 데이터에서 뽑고 요금을 모르는 곳은 뺀다', () => {
    const quick = quickPicks([long, unknown, near, short])
    expect(quick[0].nearerUnpriced).toBe(true)
    expect(quick.map((q) => [q.dl.lot.id, q.roles, q.fee1h, q.fee4h])).toEqual([
      ['near', ['near'], 6000, 24000],
      ['short', ['short'], 2500, 14500],
      ['long', ['long'], 3000, 5000],
    ])
  })

  it('한 곳이 여러 역할이면 카드 하나로 합치고, 같은 요금이면 가까운 곳을 고른다', () => {
    const twin = lot('twin', 900, { baseFee: 3000, extraFee: 3000 })
    expect(quickPicks([twin, near])).toMatchObject([{ roles: ['near', 'short', 'long'] }])
    expect(quickPicks([unknown])).toEqual([])
  })

  it('부설 주차장과 공공데이터의 무료 표기를 가장 싼 곳으로 내세우지 않는다', () => {
    const attached = lot('attached', 700, { baseFee: 100, extraFee: 100 })
    attached.lot.type = '부설'
    const free = lot('free', 20, { isFree: true, baseFee: 0, extraFee: 0 })
    expect(quickPicks([attached, free, near]).map((q) => q.dl.lot.id)).toEqual(['near'])
    expect(splitFeeRows([free]).unknown).toHaveLength(1)
    expect(splitFeeRows([hideUnreliable(near)]).unknown).toHaveLength(1)
  })
})

it('요금 막대는 1시간이 싼 순이고, 계산할 수 없는 곳은 따로 둔다', () => {
  const { rows, unknown: rest } = splitFeeRows([near, unknown, long, short])
  expect(rows.map((r) => r.dl.lot.id)).toEqual(['short', 'long', 'near'])
  expect(rows[2].fees).toEqual([6000, 12000, 24000])
  expect(rest.map((dl) => dl.lot.id)).toEqual(['unknown'])
})

it('분포 그림은 북쪽을 위로 두고 1km 를 1 로 줄인다', () => {
  const dots = toMapDots(
    [{ slug: 'a', destinationId: 'D', comparisonLotIds: ['n', 'e', 'far', 'none'] }],
    [{ id: 'D', lat: 37.5, lng: 127 }],
    [
      { id: 'n', lat: 37.5045, lng: 127 },
      { id: 'e', lat: 37.5, lng: 127.01 },
      { id: 'far', lat: 37.6, lng: 127 },
    ],
  )
  expect(dots.a).toHaveLength(2)
  expect(dots.a[0][1]).toBeCloseTo(-0.5, 1)
  expect(dots.a[1][0]).toBeCloseTo(0.88, 1)
})
