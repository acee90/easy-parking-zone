import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from '@tanstack/react-router'
import { describe, expect, it } from 'vitest'
import { Route as directory } from '@/routes/wiki/all'

describe('전체 주차장 목록 URL', () => {
  it.each([
    ['/wiki/all', '/wiki/all'],
    ['/wiki/all?page=1', '/wiki/all'],
    ['/wiki/all?page=0', '/wiki/all'],
    ['/wiki/all?region=서울&page=1', '/wiki/all?region=서울'],
    ['/wiki/all?page=2', '/wiki/all?page=2'],
  ])('%s에서 서버가 사용할 주소는 %s다', (input, expected) => {
    const root = createRootRoute()
    const route = createRoute({
      getParentRoute: () => root,
      path: '/wiki/all',
      validateSearch: directory.options.validateSearch,
      search: directory.options.search,
    })
    const router = createRouter({
      routeTree: root.addChildren([route]),
      history: createMemoryHistory({ initialEntries: [input] }),
    })

    const location = router.buildLocation({
      to: '/wiki/all',
      search: true,
      _includeValidateSearch: true,
    })
    expect(decodeURI(location.href)).toBe(expected)
  })
})
