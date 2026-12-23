import { describe, expect, it } from 'vitest'
import type { ParkingLot } from '@/types/parking'
import { generateFaqItems } from './faq-generator'

function answer(difficulty: ParkingLot['difficulty']): string | undefined {
  const lot: ParkingLot = {
    id: 'KA-999',
    name: '테스트 주차장',
    type: '노외',
    address: '서울 성동구 성수동',
    lat: 37.544,
    lng: 127.055,
    totalSpaces: 50,
    operatingHours: {
      weekday: { start: '09:00', end: '21:00' },
      saturday: { start: '09:00', end: '21:00' },
      holiday: { start: '09:00', end: '21:00' },
    },
    pricing: { isFree: false, baseTime: 30, baseFee: 1000, extraTime: 10, extraFee: 500 },
    difficulty,
  }
  return generateFaqItems(lot, []).find((i) => i.question.includes('초보운전자'))?.answer
}

describe('FAQ 난이도 답변', () => {
  it('구조 추정치는 점수로 말하지 않는다', () => {
    expect(answer({ score: 2.9, reviewCount: 0, reliability: 'structural' })).toBe(
      '아직 이용자 후기가 없어 쉬움 점수를 매기지 않았습니다.',
    )
  })
  it('후기가 한두 건이면 점수로 말하지 않는다', () => {
    const text = answer({ score: 3.6, reviewCount: 1, reliability: 'estimated' })
    expect(text).toContain('1건뿐')
    expect(text).not.toContain('3.6')
  })
  it('후기 3건부터 점수로 답한다', () => {
    expect(answer({ score: 3.6, reviewCount: 3, reliability: 'confirmed' })).toContain('3.6점')
  })
})
