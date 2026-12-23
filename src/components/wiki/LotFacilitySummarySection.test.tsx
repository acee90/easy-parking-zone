import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { getVerifiedParkingGuide } from '@/lib/verified-parking-guides'
import type { ParkingLot } from '@/types/parking'
import { LotFacilitySummarySection } from './LotFacilitySummarySection'

function makeLot(over: Partial<ParkingLot> = {}): ParkingLot {
  return {
    id: 'KA-1869470080',
    name: '성수역3번출구앞 노상공영주차장',
    type: '노상',
    address: '서울 성동구 성수동2가 276-5',
    lat: 37.544,
    lng: 127.056,
    totalSpaces: 46,
    paymentMethods: '카드',
    notes: 'null',
    operatingHours: {
      weekday: { start: '09:00', end: '19:00' },
      saturday: { start: '09:00', end: '19:00' },
      holiday: { start: '09:00', end: '19:00' },
    },
    pricing: { isFree: false, baseTime: 5, baseFee: 250, extraTime: 5, extraFee: 250 },
    difficulty: { score: 2.9, reviewCount: 0, reliability: 'none' },
    ...over,
  }
}

describe('LotFacilitySummarySection', () => {
  it('구조 안내, 공식 출처 구분, null 문자열 필터링을 수행한다', () => {
    const guide = getVerifiedParkingGuide('KA-1869470080')
    render(<LotFacilitySummarySection lot={makeLot()} verifiedGuide={guide} />)
    expect(screen.getByText('이용 정보')).toBeTruthy()
    expect(screen.getByText('노상 주차장')).toBeTruthy()
    expect(screen.getByText(/평행주차/)).toBeTruthy()
    expect(screen.getByText('카드')).toBeTruthy()
    expect(screen.getByText(/운영기관 공식 안내/)).toBeTruthy()
    expect(screen.queryByText('null')).toBeNull()
  })

  it('유저 제보가 반영된 일반 주차장은 출처에 이용자 제보 반영을 표시한다', () => {
    render(
      <LotFacilitySummarySection
        lot={makeLot({ id: 'KA-999', type: '노외', totalSpaces: 120, notes: '입구 차단기 있음' })}
        fieldSources={{ fee: 'user', hours: 'official', spaces: 'official' }}
      />,
    )
    expect(screen.getByText(/대형 노외 주차장/)).toBeTruthy()
    expect(screen.getByText('입구 차단기 있음')).toBeTruthy()
    expect(screen.getByText('지도·주차 서비스 등록 정보 · 이용자 제보 반영')).toBeTruthy()
  })
})
