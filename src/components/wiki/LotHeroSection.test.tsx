import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { generateFaqItems } from '@/lib/faq-generator'
import { isFieldGroupEmpty } from '@/lib/lot-field-groups'
import { buildParkingLotJsonLd } from '@/lib/parking-jsonld'
import type { ParkingLot } from '@/types/parking'
import { LotHeroSection } from './LotHeroSection'

function makeLot(over: Partial<ParkingLot> = {}): ParkingLot {
  return {
    id: 'KA-1',
    name: '테스트 주차장',
    type: '노외',
    address: '서울시 어딘가',
    lat: 37.5,
    lng: 127,
    totalSpaces: 186,
    phone: null,
    pricing: {
      isFree: false,
      baseTime: 30,
      baseFee: 1000,
      extraTime: 15,
      extraFee: 500,
      dailyMax: 10000,
    },
    // 활성 신호 없음 — final_score 는 3.0 prior 그대로다
    difficulty: { score: 3.0, reviewCount: 0, reliability: 'none' },
    operatingHours: {
      weekday: { start: '09:00', end: '21:00' },
      saturday: { start: '09:00', end: '21:00' },
      holiday: { start: '09:00', end: '21:00' },
    },
    ...over,
  } as ParkingLot
}

function factTexts(): string[] {
  const list = document.querySelector('[data-testid="lot-facts"]')
  return list ? [...list.children].map((c) => (c as HTMLElement).textContent ?? '') : []
}

describe('LotHeroSection 핵심 정보', () => {
  it('시간제 유료 주차장은 1시간 요금과 하루 최대를 한 칸에 담는다', () => {
    render(<LotHeroSection lot={makeLot()} />)
    const texts = factTexts()
    expect(texts[0]).toContain('1시간 요금')
    expect(texts[0]).toContain('2,000')
    // 요금표를 사람이 읽는 단위로
    expect(texts[0]).toContain('30분 1,000원, 이후 15분마다 500원')
    // 1일 최대는 독립된 칸이 아니라 요금 칸의 캡션이다
    expect(texts[0]).toContain('하루 최대 10,000원')
    expect(texts[1]).not.toContain('하루 최대')
  })

  it('두 번째 칸은 1일 최대가 아니라 운영 시간이다', () => {
    render(<LotHeroSection lot={makeLot()} />)
    const texts = factTexts()
    expect(texts[1]).toContain('평일 운영')
    expect(texts[1]).toContain('09:00-21:00')
    // 세 요일이 같으면 캡션에 시각을 두 번 더 늘어놓지 않는다
    expect(texts[1]).toContain('토·공휴일 동일')
  })

  it('평일과 다른 요일만 캡션에 적는다', () => {
    render(
      <LotHeroSection
        lot={makeLot({
          operatingHours: {
            weekday: { start: '09:00', end: '21:00' },
            saturday: { start: '10:00', end: '18:00' },
            holiday: { start: '09:00', end: '21:00' },
          },
        })}
      />,
    )
    const hours = factTexts().find((t) => t.includes('평일 운영')) ?? ''
    expect(hours).toContain('토 10:00-18:00')
    expect(hours).not.toContain('공휴일')
  })

  it('평일만 다르고 토·공휴일이 같으면 시각을 한 번만 적는다', () => {
    render(
      <LotHeroSection
        lot={makeLot({
          operatingHours: {
            weekday: { start: '09:00', end: '18:00' },
            saturday: { start: '00:00', end: '24:00' },
            holiday: { start: '00:00', end: '23:59' },
          },
        })}
      />,
    )
    // 끝 시각 인코딩이 달라도 둘 다 24시간이라 같은 문장이 된다
    expect(factTexts()[1]).toContain('토·공휴일 24시간')
  })

  it('24시간 운영은 00:00-24:00 이 아니라 「24시간」으로 적는다', () => {
    // MODU·하이파킹이 주는 인코딩. 미상으로 보던 시절엔 「정보 없음」이 나왔다 (9,835곳)
    render(
      <LotHeroSection
        lot={makeLot({
          operatingHours: {
            weekday: { start: '00:00', end: '24:00' },
            saturday: { start: '00:00', end: '24:00' },
            holiday: { start: '00:00', end: '24:00' },
          },
        })}
      />,
    )
    const hours = factTexts()[1]
    expect(hours).toContain('24시간')
    expect(hours).not.toContain('24:00')
    expect(hours).not.toContain('정보 없음')
  })

  it('운영시간을 모르면 칸을 지우지 않고 「정보 없음」으로 남긴다', () => {
    render(
      <LotHeroSection
        lot={makeLot({
          operatingHours: {
            weekday: { start: 'null', end: 'null' },
            saturday: { start: '', end: '' },
            holiday: { start: '00:00', end: '00:00' },
          },
        })}
      />,
    )
    const hours = factTexts()[1]
    expect(hours).toContain('운영 시간')
    expect(hours).toContain('정보 없음')
    // 크롤러가 써 넣은 문자열 'null' 이 화면에 나오면 안 된다
    expect(hours).not.toContain('null')
  })

  it('요금표는 없고 1일 최대만 아는 곳은 그 값을 요금 칸에 세운다', () => {
    render(
      <LotHeroSection
        lot={makeLot({
          pricing: {
            isFree: false,
            baseTime: 0,
            baseFee: 0,
            extraTime: 0,
            extraFee: 0,
            dailyMax: 20000,
          },
        })}
      />,
    )
    const fee = factTexts()[0]
    // 값 자리에 아는 금액이 서고, 모르는 건 캡션에서만 말한다
    expect(fee).toBe('하루 최대20,000원시간당 요금 정보 없음')
  })

  it('기본시간이 하루 이상이면 「1시간 예상」이 아니라 「종일 정액」이다', () => {
    render(
      <LotHeroSection
        lot={makeLot({
          pricing: {
            isFree: false,
            baseTime: 1440,
            baseFee: 2000,
            extraTime: 0,
            extraFee: 0,
            dailyMax: 2000,
          },
        })}
      />,
    )
    const texts = factTexts()
    expect(texts[0]).toContain('종일 정액')
    expect(texts[0]).not.toContain('1시간 요금')
    // 1440분이 아니라 24시간으로 읽힌다
    expect(texts[0]).toContain('24시간')
    // 같은 금액을 두 번 쓰지 않는다 — 정액제에선 1일 최대를 캡션에 되풀이하지 않는다
    expect(texts[0]).not.toContain('하루 최대')
  })

  it('요금표가 모자란 유료 주차장은 요금 칸을 아예 그리지 않는다', () => {
    render(
      <LotHeroSection
        lot={makeLot({
          pricing: {
            isFree: false,
            baseTime: 0,
            baseFee: 0,
            extraTime: 0,
            extraFee: 0,
          },
        })}
      />,
    )
    const texts = factTexts()
    const fee = texts.find((t) => t.includes('주차 요금')) ?? ''
    expect(fee).toContain('정보 없음')
  })

  it('무료 회차·할인 조건이 있으면 지표 위에 그대로 보여준다', () => {
    render(
      <LotHeroSection lot={makeLot({ notes: 'CGV 이용 시 최대 5시간 무료 주차 혜택 제공' })} />,
    )
    expect(screen.getByText('CGV 이용 시 최대 5시간 무료 주차 혜택 제공')).toBeTruthy()
  })

  it('주차면 수를 모르면 칸을 지우지 않고 「정보 없음」으로 남긴다', () => {
    // 칸을 빼면 우리가 모르는 건지 그런 항목이 없는 건지 구분되지 않는다
    render(<LotHeroSection lot={makeLot({ totalSpaces: 0 })} />)
    const spaces = factTexts().find((t) => t.includes('주차면')) ?? ''
    expect(spaces).toContain('정보 없음')
  })

  // 빈 칸을 눌러 제보하는 흐름의 전제 — 「정보 없음」 판정과 서버의 「비어 있음」 판정이
  // 어긋나면 유저가 빈 칸을 채웠는데 "관리자 확인 후 반영" 이 뜬다
  it('「정보 없음」으로 그리는 칸은 서버도 비어 있다고 본다', () => {
    const empty = makeLot({
      totalSpaces: 0,
      pricing: { isFree: false, baseTime: 0, baseFee: 0, extraTime: 0, extraFee: 0 },
      operatingHours: {
        weekday: { start: '', end: '' },
        saturday: { start: '', end: '' },
        holiday: { start: '', end: '' },
      },
    })
    render(<LotHeroSection lot={empty} />)
    const texts = factTexts()
    expect(texts[0]).toContain('정보 없음')
    expect(texts[1]).toContain('정보 없음')
    expect(texts[2]).toContain('정보 없음')
    for (const group of ['fee', 'hours', 'spaces'] as const) {
      expect(isFieldGroupEmpty(empty, group)).toBe(true)
    }
  })

  it('세 칸 모두 빈 칸이어도 연필로 제보할 수 있다', () => {
    render(<LotHeroSection lot={makeLot({ totalSpaces: 0 })} />)
    for (const label of ['1시간 요금', '평일 운영', '주차면']) {
      expect(screen.getByRole('button', { name: `${label} 수정 제안` })).toBeTruthy()
    }
  })

  it('길찾기는 항상, 전화는 번호가 있을 때만 둔다', () => {
    const { rerender } = render(<LotHeroSection lot={makeLot({ phone: undefined })} />)
    expect(screen.getByRole('button', { name: '길찾기' })).toBeTruthy()
    expect(screen.queryByRole('link', { name: /전화/ })).toBeNull()
    rerender(<LotHeroSection lot={makeLot({ phone: '02-123-4567' })} />)
    expect(screen.getByRole('link', { name: '전화 02-123-4567' }).getAttribute('href')).toBe(
      'tel:02-123-4567',
    )
  })

  it('추가 요금을 모르면 기본요금만 적고 1시간 요금을 지어내지 않는다', () => {
    const pricing = { isFree: false, baseTime: 30, baseFee: 1000, extraTime: 0, extraFee: 0 }
    render(<LotHeroSection lot={makeLot({ pricing })} />)
    expect(factTexts()[0]).toBe('주차 요금30분 1,000원이후 요금 정보 없음')
  })

  it('관광버스 전용이면 무료 알약과 무료 조건을 띄우지 않는다', () => {
    const pricing = { isFree: true, baseTime: 0, baseFee: 0, extraTime: 0, extraFee: 0 }
    render(
      <LotHeroSection lot={makeLot({ id: '104-1-1', notes: '관광버스 전용(무료)', pricing })} />,
    )
    expect(factTexts()[0]).toContain('관광버스 전용')
    expect(screen.queryByText('무료')).toBeNull()
    expect(screen.queryByText('무료 조건')).toBeNull()
  })

  it('유저 제보로 선 값에는 「유저제보」 배지가 붙는다', () => {
    render(
      <LotHeroSection
        lot={makeLot()}
        fieldSources={{ fee: 'user', hours: 'official', spaces: 'verified' }}
      />,
    )
    const texts = factTexts()
    expect(texts[0]).toContain('유저제보')
    // 관리자가 확인한 값은 원본과 같은 무게로 그린다 — 배지 없음
    expect(texts[2]).not.toContain('유저제보')
    expect(texts[1]).not.toContain('유저제보')
  })

  // 크롤러가 써 넣은 문자열 'null' 이 681곳에 있다. 그대로 두면 「무료 조건 null」 이 나온다
  it('비고가 문자열 null 이면 그 줄을 그리지 않는다', () => {
    const { container } = render(<LotHeroSection lot={makeLot({ notes: 'null' })} />)
    expect(container.textContent).not.toContain('무료 조건')
  })

  it('주소와 이름은 항상 나온다', () => {
    render(<LotHeroSection lot={makeLot()} />)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('테스트 주차장')
    expect(screen.getByText('서울시 어딘가')).toBeTruthy()
  })
})

describe('검증된 안내와 기존 DB가 충돌하는 경우', () => {
  it('IFC를 무료로 표시하지 않고 FAQ·구조화데이터도 공식 조건을 쓴다', () => {
    const lot = makeLot({
      id: 'KA-2056009871',
      notes: '종일 무료',
      aiTipPricing: '모든 방문객 무료',
      pricing: { isFree: true, baseTime: 0, baseFee: 0, extraTime: 0, extraFee: 0 },
    })
    render(<LotHeroSection lot={lot} />)
    expect(factTexts()[0]).toContain('6,000')
    expect(screen.queryByText('무료')).toBeNull()
    expect(screen.queryByText('종일 무료')).toBeNull()
    const faq = generateFaqItems(lot, [])
    expect(faq[0].answer).toContain('30분 이내 회차만 무료')
    expect(faq[0].answer).not.toContain('모든 방문객 무료')
    expect(buildParkingLotJsonLd(lot).isAccessibleForFree).toBe(false)
  })
})
