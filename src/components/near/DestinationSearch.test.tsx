// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DestinationSearch } from './DestinationSearch'

const { navigate, stations, lots, state } = vi.hoisted(() => ({
  navigate: vi.fn(),
  stations: vi.fn(),
  lots: vi.fn(),
  state: { __TSR_key: 'a' },
}))
vi.mock('@tanstack/react-router', () => ({
  Link: ({ children }: { children: ReactNode }) => <a href="/">{children}</a>,
  useNavigate: () => navigate,
  useHydrated: () => true,
  useRouter: () => ({ history: { location: { state } } }),
}))
vi.mock('@/server/destinations', () => ({ searchDestinations: stations }))
vi.mock('@/server/parking', () => ({ searchParkingLots: lots }))

const station = (name: string, id = 'D-1') => ({ id, name, slug: `${name}-${id}`, lotCount: 10 })
const type = (value: string) =>
  fireEvent.change(screen.getByRole('searchbox'), { target: { value } })
const enter = () => fireEvent.submit(screen.getByRole('searchbox').closest('form') as HTMLElement)
const wait = (ms = 400) => act(() => vi.advanceTimersByTimeAsync(ms))
const status = () => screen.getByRole('status').textContent
const opened = () => navigate.mock.calls.map(([to]) => to.params?.slug).filter(Boolean)

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
  state.__TSR_key = Math.random().toString()
  lots.mockResolvedValue([])
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.resetAllMocks()
})

// 찾은 검색어는 모듈에 남으므로 테스트마다 다른 말을 쓴다
describe('DestinationSearch', () => {
  it('역이 없어도 이용자가 요청하기 전에는 전체 주차장을 훑지 않는다', async () => {
    stations.mockResolvedValue([])
    render(<DestinationSearch />)
    type('성수여')
    await wait()
    expect(status()).toContain('맞는 역이 없습니다')
    expect(lots).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: /주변 장소에서 찾기/ }))
    await wait()
    expect(lots).toHaveBeenCalledTimes(1)
  })

  it('결과가 오기 전에 누른 Enter 를 기억해 역 페이지를 연다', async () => {
    stations.mockResolvedValue([station('강남역')])
    render(<DestinationSearch />)
    type('강남')
    enter()
    expect(opened()).toEqual([])
    await wait()
    expect(opened()).toEqual(['강남역-D-1'])
  })

  it('역이 여럿이고 이름이 같은 곳이 없으면 고르게 둔다', async () => {
    stations.mockResolvedValue([station('시민공원역'), station('올림픽공원역', 'D-2')])
    render(<DestinationSearch />)
    type('공원')
    enter()
    await wait()
    expect(opened()).toEqual([])
    expect(status()).toBe('역 2곳')
    expect(lots).not.toHaveBeenCalled()
  })

  it('늦게 온 옛 검색 결과를 보여 주지 않는다', async () => {
    let finish: (v: unknown) => void = () => {}
    stations.mockReturnValueOnce(
      new Promise((r) => {
        finish = r
      }),
    )
    stations.mockResolvedValue([station('잠실역')])
    render(<DestinationSearch />)
    type('서울')
    await wait()
    type('잠실')
    await wait()
    await act(async () => finish([station('서울역')]))
    expect(screen.queryByText('서울역')).toBeNull()
    expect(screen.getByText('잠실역')).toBeTruthy()
  })

  it('역 검색에 실패하면 알리고 다시 찾게 한다', async () => {
    stations.mockRejectedValueOnce(new Error('offline'))
    stations.mockResolvedValue([station('부산역')])
    render(<DestinationSearch />)
    type('부산')
    await wait()
    expect(status()).toContain('검색하지 못했습니다')
    expect(lots).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: '다시 찾기' }))
    await wait()
    expect(status()).toBe('역 1곳')
  })

  it('뒤로 돌아오면 검색어와 결과를 서버에 묻지 않고 되살린다', async () => {
    stations.mockResolvedValue([station('대전역')])
    const first = render(<DestinationSearch />)
    type('대전')
    await wait()
    first.unmount()
    stations.mockClear()
    render(<DestinationSearch />)
    expect(screen.getByText('대전역')).toBeTruthy()
    await wait()
    expect(stations).not.toHaveBeenCalled()
  })

  it('개수가 잘렸으면 전체 수처럼 적지 않고, 주변 장소로 찾은 곳을 밝힌다', async () => {
    stations.mockResolvedValue([])
    lots.mockResolvedValue(
      Array.from({ length: 20 }, (_, i) => ({ id: `L${i}`, name: '영동대로', address: '서울' })),
    )
    render(<DestinationSearch />)
    type('코엑스')
    enter()
    await wait()
    expect(status()).toContain('20곳까지만')
    expect(screen.getAllByText('코엑스 근처 · 서울')).toHaveLength(20)
  })

  it('Enter 를 누르고 다른 화면으로 떠났으면 늦은 결과로 끌고 가지 않는다', async () => {
    stations.mockResolvedValue([station('울산역')])
    render(<DestinationSearch />)
    type('울산')
    enter()
    state.__TSR_key = 'guides'
    await wait()
    expect(opened()).toEqual([])
  })

  it('실패한 뒤 Enter 로도 다시 찾는다', async () => {
    stations.mockRejectedValueOnce(new Error('offline'))
    stations.mockResolvedValue([station('광주역')])
    render(<DestinationSearch />)
    type('광주')
    await wait()
    enter()
    await wait()
    expect(opened()).toEqual(['광주역-D-1'])
  })

  it('찾는 동안 Enter 를 거듭 눌러도 전체 주차장은 한 번만 훑는다', async () => {
    stations.mockResolvedValue([])
    lots.mockReturnValue(new Promise(() => {}))
    render(<DestinationSearch />)
    type('스타필드')
    await wait()
    enter()
    enter()
    enter()
    expect(lots).toHaveBeenCalledTimes(1)
  })
})
