import { describe, expect, it } from 'vitest'
import type { Destination, ParkingLot } from '@/types/parking'
import { buildDestinationJsonLd, buildDestinationTitle } from './destination-jsonld'
import { getEditorialGuide } from './editorial-guides'
import { buildGuideArticleJsonLd } from './guide-jsonld'
import { buildParkingDetailTitle, buildParkingLotJsonLd } from './parking-jsonld'
import { SITE_ALTERNATE_NAMES, SITE_SEO_NAME } from './site'
import { getVerifiedParkingGuide } from './verified-parking-guides'

const baseDest: Destination = {
  id: 'D-0152',
  name: '성수역',
  slug: '성수역-D-0152',
  category: 'station',
  lat: 37.544569,
  lng: 127.055982,
  lotCount: 16,
  freeCount: 4,
  publishedAt: '2026-12-01',
  source: 'public_data',
}

const baseLot: ParkingLot = {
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
  pricing: {
    isFree: false,
    baseTime: 30,
    baseFee: 1000,
    extraTime: 10,
    extraFee: 500,
  },
  difficulty: { score: 3.0, reviewCount: 0, reliability: 'none' },
}

describe('검색 의도 타이틀 및 JSON-LD 이미지', () => {
  it('목적지 타이틀에 요금 비교·무료·초보 추천·연도를 담는다', () => {
    expect(buildDestinationTitle(baseDest, 2)).toBe(
      '성수역 근처 주차장 16곳 요금 비교 · 무료 4곳 · 초보 추천 2곳 (2026) | 쉬운주차장',
    )
    expect(buildDestinationTitle({ ...baseDest, freeCount: 0 }, 0)).toBe(
      '성수역 근처 주차장 16곳 요금 비교 (2026) | 쉬운주차장',
    )
    const { place } = buildDestinationJsonLd(baseDest, [])
    expect(place.image).toBe('https://easy-parking.xyz/api/og/near/D-0152.png')
  })

  it('주차장 상세 타이틀이 공식 안내·방문 확인·무료·일반을 구분한다', () => {
    expect(buildParkingDetailTitle(baseLot)).toBe(
      '테스트 주차장 (서울 성동구 성수동) 요금·운영시간·주차 난이도 (2026) | 쉬운주차장',
    )
    expect(
      buildParkingDetailTitle({
        ...baseLot,
        id: '152-1-000001',
        pricing: { isFree: true, baseTime: 0, baseFee: 0, extraTime: 0, extraFee: 0 },
      }),
    ).toBe('테스트 주차장 (서울 성동구 성수동) 무료 주차·운영시간·난이도 (2026) | 쉬운주차장')
    // 지도 서비스의 무료 표기는 조건을 몰라 제목에서 무료라고 하지 않는다
    expect(
      buildParkingDetailTitle({
        ...baseLot,
        id: 'KA-1',
        pricing: { isFree: true, baseTime: 0, baseFee: 0, extraTime: 0, extraFee: 0 },
      }),
    ).toBe('테스트 주차장 (서울 성동구 성수동) 요금·운영시간·주차 난이도 (2026) | 쉬운주차장')
    // 이름에 이미 있는 지역은 되풀이하지 않는다
    expect(buildParkingDetailTitle({ ...baseLot, name: '성동구 성수동 공영주차장' })).toBe(
      '성동구 성수동 공영주차장 (서울) 요금·운영시간·주차 난이도 (2026) | 쉬운주차장',
    )
    expect(buildParkingDetailTitle(baseLot, { visitCheck: { topic: '나선형 진입로' } })).toBe(
      '테스트 주차장 요금·운영시간 · 나선형 진입로 (2026) | 쉬운주차장',
    )
    const paidGuide = getVerifiedParkingGuide('KA-1869470080')
    const freeGuide = getVerifiedParkingGuide('KA-732776068')
    expect(buildParkingDetailTitle(baseLot, { guide: paidGuide })).toBe(
      '테스트 주차장 요금·할인·운영시간 안내 (2026) | 쉬운주차장',
    )
    expect(buildParkingDetailTitle(baseLot, { guide: freeGuide })).toBe(
      '테스트 주차장 무료 주차·진입 안내 (2026) | 쉬운주차장',
    )
    expect(buildParkingLotJsonLd(baseLot).image).toBe(
      'https://easy-parking.xyz/api/og/wiki/KA-999.png',
    )
  })

  it('사이트 SEO 브랜드명과 가이드 JSON-LD가 쉬운주차장 - 이지파킹으로 통일된다', () => {
    expect(SITE_SEO_NAME).toBe('쉬운주차장 - 이지파킹')
    expect(SITE_ALTERNATE_NAMES).toContain('쉬운주차장')
    expect(SITE_ALTERNATE_NAMES).toContain('이지파킹')
    const guide = getEditorialGuide('seongsu-station')
    if (!guide) throw new Error('expected seongsu-station guide')
    const jsonLd = buildGuideArticleJsonLd(guide, 16)
    expect(jsonLd.author.name).toBe('쉬운주차장 - 이지파킹')
    expect(jsonLd.publisher.name).toBe('쉬운주차장 - 이지파킹')
    expect(JSON.stringify(jsonLd)).not.toContain('쉽주')
  })
})
