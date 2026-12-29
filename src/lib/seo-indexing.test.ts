import { describe, expect, it } from 'vitest'
import type { ParkingLot } from '@/types/parking'
import { PARKING_VISIT_CHECKS } from './parking-visit-checks'
import { SEARCH_TRAFFIC_LOTS } from './search-traffic-lots'
import { getParkingDetailSeoSignalCount, shouldIndexParkingDetail } from './seo-indexing'
import { VERIFIED_PARKING_GUIDES } from './verified-parking-guides'

function makeLot(overrides: Partial<ParkingLot> = {}): ParkingLot {
  return {
    id: 'KA-1',
    name: '테스트 주차장',
    type: '부설',
    address: '서울시 강남구 테스트로 1',
    lat: 37.5,
    lng: 127,
    totalSpaces: 0,
    operatingHours: {
      weekday: { start: '00:00', end: '00:00' },
      saturday: { start: '00:00', end: '00:00' },
      holiday: { start: '00:00', end: '00:00' },
    },
    pricing: {
      isFree: false,
      baseTime: 0,
      baseFee: 0,
      extraTime: 0,
      extraFee: 0,
    },
    difficulty: {
      score: null,
      reviewCount: 0,
      reliability: 'none',
    },
    ...overrides,
  }
}

describe('shouldIndexParkingDetail', () => {
  it('이용자 리뷰가 있으면 기본 정보가 적어도 색인 허용', () => {
    expect(shouldIndexParkingDetail(makeLot(), { reviews: 1 })).toBe(true)
  })

  it('AI 요약이나 큐레이션 문구가 있으면 색인 허용', () => {
    expect(
      shouldIndexParkingDetail(makeLot({ aiSummary: '방문 전 참고할 만한 주차 팁입니다.' }), {
        reviews: 0,
      }),
    ).toBe(true)
  })

  it('공식 안내나 방문 전 확인할 점이 있는 주차장은 리뷰가 없어도 색인 허용', () => {
    expect(
      shouldIndexParkingDetail(makeLot({ id: VERIFIED_PARKING_GUIDES[0].id }), { reviews: 0 }),
    ).toBe(true)
    expect(
      shouldIndexParkingDetail(makeLot({ id: PARKING_VISIT_CHECKS[0].id }), { reviews: 0 }),
    ).toBe(true)
  })

  it('검색 유입이 확인된 주차장은 리뷰·요약·안내가 없어도 색인 허용', () => {
    for (const { id } of SEARCH_TRAFFIC_LOTS) {
      expect(shouldIndexParkingDetail(makeLot({ id }), { reviews: 0 })).toBe(true)
    }
  })

  it('리뷰·요약·안내 없이 공공데이터 구조화 정보만 3개 이상인 상세는 noindex', () => {
    const lot = makeLot({
      totalSpaces: 120,
      operatingHours: {
        weekday: { start: '09:00', end: '18:00' },
        saturday: { start: '00:00', end: '00:00' },
        holiday: { start: '00:00', end: '00:00' },
      },
      pricing: {
        isFree: false,
        baseTime: 30,
        baseFee: 1000,
        extraTime: 10,
        extraFee: 500,
      },
    })

    expect(getParkingDetailSeoSignalCount(lot)).toBe(3)
    expect(shouldIndexParkingDetail(lot, { reviews: 0 })).toBe(false)
  })

  it('요금·운영시간·면수·전화번호를 모두 알면 색인 허용, 하나라도 모르면 noindex', () => {
    const complete = makeLot({
      totalSpaces: 120,
      phone: '02-000-0000',
      operatingHours: {
        weekday: { start: '09:00', end: '18:00' },
        saturday: { start: '00:00', end: '00:00' },
        holiday: { start: '00:00', end: '00:00' },
      },
      pricing: { isFree: false, baseTime: 30, baseFee: 1000, extraTime: 10, extraFee: 500 },
    })
    expect(shouldIndexParkingDetail(complete, { reviews: 0 })).toBe(true)
    for (const missing of [
      { phone: undefined },
      { totalSpaces: 0 },
      { pricing: makeLot().pricing },
      { operatingHours: makeLot().operatingHours },
    ]) {
      expect(shouldIndexParkingDetail({ ...complete, ...missing }, { reviews: 0 })).toBe(false)
    }
  })

  it('이름/주소/좌표뿐인 thin 상세는 noindex 유지', () => {
    expect(shouldIndexParkingDetail(makeLot(), { reviews: 0 })).toBe(false)
  })
})
