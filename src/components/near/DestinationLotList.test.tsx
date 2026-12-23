// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { DestinationLot, ParkingLot } from '@/types/parking'
import { DestinationLotList, sortLots } from './DestinationLotList'

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children }: { children: ReactNode }) => <a href="/">{children}</a>,
}))

function dl(
  id: string,
  distanceM: number,
  score: number | null,
  reliability: ParkingLot['difficulty']['reliability'],
): DestinationLot {
  return {
    lot: {
      id,
      name: id,
      type: '노외',
      address: '서울',
      lat: 37.5,
      lng: 127,
      totalSpaces: 50,
      operatingHours: {
        weekday: { start: '09:00', end: '21:00' },
        saturday: { start: '09:00', end: '21:00' },
        holiday: { start: '09:00', end: '21:00' },
      },
      pricing: { isFree: false, baseTime: 30, baseFee: 1000, extraTime: 10, extraFee: 500 },
      difficulty: { score, reviewCount: 0, reliability },
    },
    distanceM,
    walkMinutes: 1,
    rank: 1,
    evidenceSourceId: null,
  }
}

afterEach(cleanup)

describe('목적지 비교표의 쉬움 점수', () => {
  it('후기가 뒷받침하는 점수만 그리고 구조 추정치는 —로 둔다', () => {
    render(
      <DestinationLotList
        lots={[dl('추정', 100, 3.05, 'structural'), dl('후기', 200, 3.6, 'estimated')]}
      />,
    )
    expect(screen.queryByText(/3\.0|3\.1/)).toBeNull()
    expect(screen.getAllByText(/3\.6/).length).toBeGreaterThan(0)
    const row = within(screen.getByRole('table')).getByText('추정').closest('tr')
    expect(row?.lastElementChild?.textContent).toBe('—')
  })

  it('근거 있는 점수가 하나도 없으면 난이도 열과 「쉬운 순」을 숨긴다', () => {
    render(
      <DestinationLotList lots={[dl('a', 100, 3.05, 'structural'), dl('b', 200, 3.0, 'none')]} />,
    )
    expect(screen.queryByText('난이도')).toBeNull()
    expect(screen.queryByRole('tab', { name: '쉬운 순' })).toBeNull()
    expect(screen.getByRole('tab', { name: '가까운 순' })).toBeTruthy()
  })

  it('쉬운 순: 쉬운 곳 → 모르는 곳(거리순) → 어렵다고 확인된 곳', () => {
    const sorted = sortLots(
      [
        dl('어려움', 50, 1.9, 'estimated'),
        dl('추정먼곳', 400, 3.05, 'structural'),
        dl('추정가까운곳', 100, 2.9, 'structural'),
        dl('보통', 500, 2.7, 'confirmed'),
        dl('쉬움', 600, 4.1, 'confirmed'),
      ],
      'easy',
    )
    expect(sorted.map((x) => x.lot.id)).toEqual([
      '쉬움',
      '보통',
      '추정가까운곳',
      '추정먼곳',
      '어려움',
    ])
  })
})

describe('목적지 비교표의 무료 표기와 펼치기', () => {
  const free = { isFree: true, baseTime: 0, baseFee: 0, extraTime: 0, extraFee: 0 }
  const freeLot = (id: string, distanceM: number): DestinationLot => {
    const base = dl(id, distanceM, null, 'none')
    return { ...base, lot: { ...base.lot, pricing: free } }
  }

  it('싼 순: 확인된 무료 → 유료 → 조건을 모르는 무료 표기', () => {
    const lots = [freeLot('KA-1', 10), dl('paid', 20, null, 'none'), freeLot('152-1-1', 30)]
    expect(sortLots(lots, 'cheap').map((x) => x.lot.id)).toEqual(['152-1-1', 'paid', 'KA-1'])
    expect(sortLots(lots, 'free').map((x) => x.lot.id)).toEqual(['152-1-1'])
  })

  it('20곳까지만 먼저 그리고 나머지는 눌러서 편다', () => {
    const lots = Array.from({ length: 25 }, (_, i) => dl(`lot-${i}`, i, null, 'none'))
    render(<DestinationLotList lots={lots} />)
    expect(within(screen.getByRole('table')).queryByText('lot-20')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: '나머지 5곳 더 보기' }))
    expect(within(screen.getByRole('table')).getByText('lot-24')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /더 보기/ })).toBeNull()
  })
})
