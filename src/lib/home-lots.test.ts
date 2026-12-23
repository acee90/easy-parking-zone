import { describe, expect, it } from 'vitest'
import type { DestinationLot, ParkingLot } from '@/types/parking'
import { attachQuotes, pickHomeArea, shortLotName } from './home-lots'

const lot = (
  id: string,
  walkMinutes: number,
  pricing: Partial<ParkingLot['pricing']>,
  over: Partial<ParkingLot> = {},
): DestinationLot => ({
  lot: {
    id,
    name: `${id} 주차장`,
    type: '노외',
    totalSpaces: 0,
    pricing: { isFree: false, baseTime: 0, baseFee: 0, extraTime: 0, extraFee: 0, ...pricing },
    ...over,
  } as ParkingLot,
  distanceM: walkMinutes * 67,
  walkMinutes,
  rank: walkMinutes,
  evidenceSourceId: null,
})
const hour = (baseFee: number) => ({ baseTime: 60, baseFee })

describe('pickHomeArea', () => {
  it('이후 요금을 모르는 30분 요금도 환산해 견주고, 적힌 요금 그대로 보여 준다', () => {
    const { lead, leadIsCheapest } = pickHomeArea(
      [lot('KA-1', 4, hour(1800)), lot('KA-2', 2, { baseTime: 30, baseFee: 400 })],
      3,
    )
    expect(lead).toMatchObject({ id: 'KA-2', feeText: '30분 400원', hourly: 800, isHourFee: false })
    expect(leadIsCheapest).toBe(true)
  })

  it('무료 표기와 처음만 무료인 곳은 가장 싼 곳으로 세우지 않는다', () => {
    const { lead, leadIsCheapest } = pickHomeArea(
      [
        lot('KA-1', 1, { isFree: true }),
        lot('KA-2', 1, { baseTime: 60, baseFee: 0 }),
        lot('KA-3', 3, hour(3000)),
      ],
      3,
    )
    expect(lead?.id).toBe('KA-3')
    // 첫 1시간이 무료인 KA-2 가 더 쌀 수 있어 최저라고 하지 않는다
    expect(leadIsCheapest).toBe(false)
  })

  it('첫 1시간만 무료인 곳을 0원이나 최저라고 하지 않는다', () => {
    const later = { baseTime: 360, baseFee: 0, extraTime: 10, extraFee: 500 }
    const area = pickHomeArea([lot('KA-1', 2, later), lot('KA-2', 3, hour(3000))], 3)
    expect(area.lead).toMatchObject({ id: 'KA-1', feeText: '첫 6시간 무료', isHourFee: false })
    expect(area.leadIsCheapest).toBe(false)
  })

  it('폐쇄됐거나 전용인 곳은 어디에도 넣지 않는다', () => {
    const { lead, rows } = pickHomeArea(
      [lot('KA-1', 1, {}, { notes: '임시폐쇄' }), lot('KA-2', 2, { isFree: true })],
      3,
    )
    expect(lead).toMatchObject({ id: 'KA-2', feeText: '무료 표기' })
    expect(rows).toEqual([])
  })

  it('후기는 같은 주차장에만 붙는다', () => {
    const area = pickHomeArea([lot('KA-1', 1, hour(1000)), lot('KA-2', 2, hour(2000))], 3)
    const { lead, rows } = attachQuotes(area, { 'KA-2': { score: 5, comment: '넓어요' } })
    expect(lead?.quote).toBeUndefined()
    expect(rows[0].quote?.comment).toBe('넓어요')
  })

  it('5분 안에 견줄 곳이 없으면 최저라고 하지 않는다', () => {
    const area = pickHomeArea([lot('KA-1', 9, hour(1000)), lot('KA-2', 2, {})], 3)
    expect(area.lead?.id).toBe('KA-1')
    expect(area.leadIsCheapest).toBe(false)
    expect(pickHomeArea([], 3)).toEqual({ lead: null, leadIsCheapest: false, rows: [] })
  })

  it('가까운 곳과 자리 많은 곳을 거리순으로 놓고 겹치지 않는다', () => {
    const { lead, rows } = pickHomeArea(
      [
        lot('KA-1', 1, hour(6000)),
        lot('KA-2', 2, hour(3000)),
        lot('KA-3', 3, hour(6000)),
        lot('KA-4', 4, hour(6000)),
        lot('KA-5', 5, hour(7000), { totalSpaces: 300 }),
      ],
      3,
    )
    expect(lead?.id).toBe('KA-2')
    expect(rows.map((r) => [r.id, r.tag])).toEqual([
      ['KA-1', '가장 가까움'],
      ['KA-3', undefined],
      ['KA-5', '자리 많음'],
    ])
  })
})

describe('shortLotName', () => {
  it('뒤에 붙은 주차장만 떼고 뜻이 남지 않는 이름은 그대로 둔다', () => {
    expect(shortLotName('이마트 죽전점 주차장')).toBe('이마트 죽전점')
    expect(shortLotName('유원지식산업센터 민영 주차장')).toBe('유원지식산업센터 민영 주차장')
    expect(shortLotName('공영주차장')).toBe('공영주차장')
  })
})
