import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { ParkingLot } from '@/types/parking'
import { FeeCalculatorSection } from './FeeCalculatorSection'

function makeLot(over: Partial<ParkingLot> = {}): ParkingLot {
  return {
    id: 'KA-100',
    name: '테스트 공영',
    type: '노외',
    address: '서울 성동구',
    lat: 37.54,
    lng: 127.05,
    totalSpaces: 80,
    operatingHours: {
      weekday: { start: '09:00', end: '18:00' },
      saturday: { start: '09:00', end: '18:00' },
      holiday: { start: '09:00', end: '18:00' },
    },
    pricing: {
      isFree: false,
      baseTime: 30,
      baseFee: 1000,
      extraTime: 10,
      extraFee: 500,
    },
    difficulty: { score: 3.0, reviewCount: 0, reliability: 'none' },
    ...over,
  }
}

describe('FeeCalculatorSection 시맨틱 요금표', () => {
  it('운영시간 안의 시간대별 예상 요금을 table로 출력한다', () => {
    render(<FeeCalculatorSection lot={makeLot()} />)
    const table = screen.getByRole('table')
    expect(table.textContent).toContain('30분')
    expect(table.textContent).toContain('1,000원')
    expect(table.textContent).toContain('1시간')
    expect(table.textContent).toContain('2,500원')
    expect(table.textContent).toContain('8시간')
    // 09:00-18:00 (540분) 초과 구간인 종일(1440분)은 표와 버튼 모두에서 제외한다.
    expect(table.textContent).not.toContain('종일')
  })

  it('추가 요금이 누락된 불완전 요금표는 렌더하지 않는다', () => {
    const { container } = render(
      <FeeCalculatorSection
        lot={makeLot({
          pricing: { isFree: false, baseTime: 30, baseFee: 1000, extraTime: 0, extraFee: 0 },
        })}
      />,
    )
    expect(container.firstChild).toBeNull()
  })
})
