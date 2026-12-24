import { describe, expect, it } from 'vitest'
import { buildCuratedLotLinks, CURATED_LOT_IDS } from './curated-lots'
import { nearestDestinations } from './near/nearby'
import { parkingPath } from './slug'

describe('buildCuratedLotLinks', () => {
  it('사이트맵 주차장 23곳을 주소의 지역에 붙인다', () => {
    expect(CURATED_LOT_IDS).toHaveLength(23)
    const links = buildCuratedLotLinks({
      'KA-1869470080': '서울 성동구 성수동2가 289-10',
      'KA-1716643525': '대전 동구 정동 1-1',
      '104-2-000008': '서울특별시 광진구 능동',
    })
    expect(links.map(({ id, region }) => [id, region])).toEqual([
      ['KA-1869470080', '서울'],
      ['KA-1716643525', '대전'],
      ['104-2-000008', '서울'],
    ])
    expect(links[0].path).toBe(parkingPath({ id: 'KA-1869470080', name: links[0].name }))
    expect(links[2].note).toMatch(/^후기: /)
  })

  it('주소가 없거나 지역을 못 찾으면 어느 허브에도 걸지 않는다', () => {
    expect(buildCuratedLotLinks({ 'KA-1869470080': null, 'KA-1716643525': 'Unknown' })).toEqual([])
  })
})

describe('nearestDestinations', () => {
  const point = (id: string, lat: number, lng: number) => ({
    id,
    name: id,
    slug: id,
    category: 'station' as const,
    lat,
    lng,
  })
  const points = [
    point('D-1', 37.5, 127.0),
    point('D-2', 37.51, 127.0),
    point('D-3', 37.6, 127.0),
    point('D-4', 37.502, 127.0),
    point('D-5', Number.NaN, 127.0),
  ]

  it('자기 자신과 좌표 없는 곳을 빼고 가까운 순으로 자른다', () => {
    const result = nearestDestinations(points, 'D-1', 2)
    expect(result.map((d) => d.id)).toEqual(['D-4', 'D-2'])
    expect(result[0].distanceM).toBeGreaterThan(200)
    expect(result[0].distanceM).toBeLessThan(250)
  })

  it('기준 목적지가 없으면 빈 목록', () => {
    expect(nearestDestinations(points, 'D-9', 3)).toEqual([])
    expect(nearestDestinations(points, 'D-5', 3)).toEqual([])
  })
})
