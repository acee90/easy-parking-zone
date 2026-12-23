// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DestinationLot, ParkingLot } from '@/types/parking'
import { DestinationLotList, sortLots } from './DestinationLotList'

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children }: { children: ReactNode }) => <a href="/">{children}</a>,
  useNavigate: () => navigate,
  useHydrated: () => true,
  useRouter: () => ({ history: { back }, state: { location: { pathname: '/near/a' } } }),
  useLocation: ({ select }: { select: (l: object) => unknown }) =>
    select({ pathname: pathname.current, state: { nearLotId: historyLotId.current ?? undefined } }),
}))
vi.mock('./DestinationMap', () => ({
  DestinationMap: ({
    lots,
    onSelect,
  }: {
    lots: DestinationLot[]
    onSelect: (id: string) => void
  }) => (
    <div data-testid="map">
      {lots.map(({ lot }) => (
        <button key={lot.id} type="button" onClick={() => onSelect(lot.id)}>
          핀 {lot.id}
        </button>
      ))}
    </div>
  ),
}))
const { navigate, back, historyLotId, pathname } = vi.hoisted(() => ({
  navigate: vi.fn(),
  back: vi.fn(),
  historyLotId: { current: null as string | null },
  pathname: { current: '/near/a' },
}))
// 화면 상태를 목적지별로 기억하므로 테스트마다 다른 목적지를 쓴다
let place = { id: 'D-0', name: '성수역', lat: 37.5, lng: 127 }
beforeEach((ctx) => {
  place = { ...place, id: ctx.task.id }
})
const summary = () => screen.getByRole('region', { name: '지도에서 고른 주차장' })
const names = () =>
  within(screen.getByRole('list'))
    .getAllByRole('link')
    .map((a) => a.textContent ?? '')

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

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  historyLotId.current = null
  pathname.current = '/near/a'
})

describe('목적지 비교표의 쉬움 점수', () => {
  it('후기가 뒷받침하는 점수만 그린다', () => {
    render(
      <DestinationLotList
        place={place}
        lots={[dl('추정', 100, 3.05, 'structural'), dl('후기', 200, 3.6, 'estimated')]}
      />,
    )
    expect(names()[0]).not.toMatch(/3\.0|3\.1/)
    expect(names()[1]).toMatch(/3\.6/)
  })

  it('근거 있는 점수가 하나도 없으면 「쉬운 순」을 숨긴다', () => {
    render(
      <DestinationLotList
        place={place}
        lots={[dl('a', 100, 3.05, 'structural'), dl('b', 200, 3.0, 'none')]}
      />,
    )
    expect(screen.queryByRole('button', { name: '쉬운 순' })).toBeNull()
    expect(screen.getByRole('button', { name: '가까운 순' })).toBeTruthy()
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
  })

  it('20곳까지만 먼저 그리고 나머지는 눌러서 편다', () => {
    const lots = Array.from({ length: 25 }, (_, i) => dl(`lot-${i}`, i, null, 'none'))
    render(<DestinationLotList place={place} lots={lots} />)
    expect(names()).toHaveLength(20)
    fireEvent.click(screen.getByRole('button', { name: '나머지 5곳 더 보기' }))
    expect(names()).toHaveLength(25)
    expect(screen.queryByRole('button', { name: /더 보기/ })).toBeNull()
  })

  it('노상 제외와 무료 거르기는 목록과 지도에 함께 적용된다', () => {
    const street = dl('성수 노상공영', 10, null, 'none')
    render(
      <DestinationLotList
        place={place}
        lots={[street, freeLot('152-1-1', 20), dl('건물', 30, null, 'none')]}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: '노상 제외' }))
    expect(names()).toHaveLength(2)
    expect(within(screen.getByTestId('map')).queryByText('핀 성수 노상공영')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: '무료 1곳' }))
    expect(names()).toHaveLength(1)
    expect(names()[0]).toContain('152-1-1')
  })

  it('상세페이지에 다녀와도 정렬과 펼침을 유지한다', () => {
    const lots = Array.from({ length: 25 }, (_, i) => dl(`lot-${i}`, i, null, 'none'))
    const { unmount } = render(<DestinationLotList place={place} lots={lots} />)
    fireEvent.click(screen.getByRole('button', { name: '싼 순' }))
    fireEvent.click(screen.getByRole('button', { name: '나머지 5곳 더 보기' }))
    unmount()
    render(<DestinationLotList place={place} lots={lots} />)
    expect(names()).toHaveLength(25)
    expect(screen.getByRole('button', { name: '싼 순' }).getAttribute('aria-pressed')).toBe('true')
  })
})

describe('지도에서 고른 주차장 요약', () => {
  const lots = [dl('a', 10, null, 'none'), dl('b', 20, null, 'none')]

  it('처음 고르면 방문 기록을 쌓고, 바꿔 고르면 갈아 끼운다', () => {
    const { rerender } = render(<DestinationLotList place={place} lots={lots} />)
    fireEvent.click(screen.getByText('핀 a'))
    expect(navigate.mock.calls[0][0]).toMatchObject({ replace: false })
    expect(navigate.mock.calls[0][0].state({})).toEqual({ nearLotId: 'a' })

    historyLotId.current = 'a'
    rerender(<DestinationLotList place={place} lots={lots} />)
    expect(within(summary()).getByText('a')).toBeTruthy()
    fireEvent.click(screen.getByText('핀 b'))
    expect(navigate.mock.calls[1][0]).toMatchObject({ replace: true })
    fireEvent.click(screen.getByRole('button', { name: '고른 주차장 요약 닫기' }))
    expect(back).toHaveBeenCalledOnce()
  })

  it('다른 화면으로 떠나는 중에는 요약을 치우지 않는다', () => {
    historyLotId.current = 'a'
    const { rerender } = render(<DestinationLotList place={place} lots={lots} />)
    historyLotId.current = null
    pathname.current = '/wiki/b'
    rerender(<DestinationLotList place={place} lots={lots} />)
    expect(summary()).toBeTruthy()
  })

  it('거르기로 빠지면 요약도 감춘다', () => {
    historyLotId.current = '노상공영'
    render(<DestinationLotList place={place} lots={[dl('노상공영', 5, null, 'none'), ...lots]} />)
    expect(summary()).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '노상 제외' }))
    expect(screen.queryByRole('region', { name: '지도에서 고른 주차장' })).toBeNull()
  })
})
