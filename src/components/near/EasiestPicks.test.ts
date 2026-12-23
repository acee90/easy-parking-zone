import { describe, expect, it } from 'vitest'
import type { DestinationLot, ParkingLot } from '@/types/parking'
import { pickEasiest } from './EasiestPicks'

function dl(
  id: string,
  score: number | null,
  reliability: ParkingLot['difficulty']['reliability'],
  reviewCount = 3,
): DestinationLot {
  return {
    lot: {
      id,
      name: id,
      difficulty: { score, reviewCount, reliability },
    } as unknown as ParkingLot,
    distanceM: 100,
    walkMinutes: 2,
    rank: 1,
    evidenceSourceId: null,
  }
}

describe('pickEasiest', () => {
  it('structural·reference·none 점수는 추천 근거로 쓰지 않는다', () => {
    const picks = pickEasiest([
      dl('a', 4.5, 'structural'),
      dl('b', 4.4, 'reference'),
      dl('c', 4.0, 'none'),
      dl('d', 3.8, 'estimated'),
      dl('e', 3.6, 'confirmed'),
    ])
    expect(picks.map((p) => p.lot.id)).toEqual(['d', 'e'])
  })
  it('점수가 높아도 리뷰가 3건 미만이면 추천하지 않는다', () => {
    expect(pickEasiest([dl('one', 5, 'estimated', 1), dl('two', 5, 'confirmed', 2)])).toEqual([])
  })
  it('실제 신호가 하나도 없으면 빈 배열 → 섹션 미렌더', () => {
    expect(pickEasiest([dl('a', 4.5, 'structural')])).toEqual([])
  })
  it('신뢰할 수 있는 점수라도 3.3점 미만이면 초보 추천에서 제외한다', () => {
    const picks = pickEasiest([
      dl('bad1', 1.6, 'confirmed'),
      dl('bad2', 1.9, 'estimated'),
      dl('borderLow', 3.2, 'confirmed'),
      dl('borderPass', 3.3, 'confirmed'),
      dl('good', 4.1, 'estimated'),
    ])
    expect(picks.map((p) => p.lot.id)).toEqual(['good', 'borderPass'])
  })
})
