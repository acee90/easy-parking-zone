import { describe, expect, it, vi } from 'vitest'
import { redirectLegacyMap } from './legacy-map'

function legacy(path: string, method = 'GET') {
  const url = new URL(path, 'https://easy-parking.xyz')
  const lot = { id: '123-1-000001', name: '공영 주차장' }
  const db = {
    prepare: vi.fn((query: string) => ({
      bind: (id: string) => ({
        first: async () => {
          if (query.includes('FROM destinations') && id === 'D-0152')
            return { slug: '성수역-D-0152' }
          if (query.includes('FROM parking_lots') && id === lot.id) return lot
          if (query.includes('FROM lot_redirects') && id === 'KA-23') return lot
          return null
        },
      }),
    })),
  }
  return redirectLegacyMap(new Request(url, { method }), url, db as unknown as D1Database)
}

describe('지도 주소 이전', () => {
  it.each([
    ['/map', '/wiki'],
    ['/map/?utm_source=naver', '/wiki'],
    ['/map?lotId=123-1-000001', '/wiki/공영-주차장-123-1-000001'],
    ['/?lotId=KA-23', '/wiki/공영-주차장-123-1-000001'],
    ['/map?near=D-0152', '/near/성수역-D-0152'],
    ['/?near=D-0152', '/near/성수역-D-0152'],
    ['/map?lotId=KA-23&near=D-0152', '/wiki/공영-주차장-123-1-000001'],
    ['/map?lotId=KA-999&near=D-0152', '/near/성수역-D-0152'],
  ])('%s에서 최종 대표 주소로 한 번에 이동한다', async (path, target) => {
    const result = await legacy(path)
    expect(result?.status).toBe(301)
    expect(decodeURI(result?.headers.get('Location') ?? '')).toBe(target)
  })

  it('홈·다른 경로와 일반 검색 파라미터는 통과시킨다', async () => {
    for (const path of ['/', '/?utm_source=naver', '/wiki?near=D-0152', '/map-guide'])
      expect(await legacy(path)).toBeNull()
  })

  it('없는 대상은 404와 탐색 링크를 반환한다', async () => {
    const result = await legacy('/map?lotId=KA-999')
    expect(result?.status).toBe(404)
    expect(await result?.text()).toContain('href="/near"')
    const head = await legacy('/?near=D-99999', 'HEAD')
    expect(head?.status).toBe(404)
    expect(head?.body).toBeNull()
  })
})
