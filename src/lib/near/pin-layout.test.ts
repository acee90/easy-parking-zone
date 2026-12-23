import { describe, expect, it } from 'vitest'
import { pickFitView, pickInitialZoom, pickLabeledPins, toPixel } from './pin-layout'

const C = { lat: 37.5446, lng: 127.0559 }
const pin = (id: string, dLng: number, label: string | null = '3,000원') => ({
  id,
  lat: C.lat,
  lng: C.lng + dLng,
  label,
})

describe('pickLabeledPins', () => {
  it('겹치면 앞선 핀만 요금을 쓰고 나머지는 점이 된다', () => {
    const pins = [pin('a', 0), pin('b', 0.0001), pin('c', 0.005)]
    expect([...pickLabeledPins(pins, 16)]).toEqual(['a', 'c'])
    expect([...pickLabeledPins([pins[1], pins[0], pins[2]], 16)]).toEqual(['b', 'c'])
  })
  it('확대하면 가려졌던 요금이 드러난다', () => {
    const pins = [pin('a', 0), pin('b', 0.0005)]
    expect(pickLabeledPins(pins, 16).size).toBe(1)
    expect(pickLabeledPins(pins, 19).size).toBe(2)
  })
  it('목적지 이름 자리는 비우고, 요금을 모르는 곳은 점으로 둔다', () => {
    expect(pickLabeledPins([pin('a', 0)], 16, [{ ...C, label: '성수역' }]).size).toBe(0)
    expect(pickLabeledPins([pin('a', 0.005, null)], 16).size).toBe(0)
  })
})

it('주변이 성기면 처음 지도를 더 넓게 잡는다', () => {
  const size = { width: 340, height: 200 }
  const dense = Array.from({ length: 10 }, (_, i) => pin(`${i}`, i * 0.0001))
  const sparse = Array.from({ length: 10 }, (_, i) => pin(`${i}`, i * 0.0008))
  expect(pickInitialZoom(C, dense, size)).toBe(16)
  expect(pickInitialZoom(C, sparse, size)).toBe(15)
  expect(pickInitialZoom(C, [], size)).toBe(14)
})

it('가이드 지도는 핀 몸통까지 모두 들어오는 가장 가까운 줌을 고른다', () => {
  const points = [
    { lat: 37.5446, lng: 127.0557 },
    { lat: 37.5528, lng: 127.0557 },
    { lat: 37.5446, lng: 127.049 },
  ]
  const { zoom, center } = pickFitView(points, { width: 350, height: 240 })
  const c = toPixel(center.lat, center.lng, zoom)
  for (const p of points) {
    const { x, y } = toPixel(p.lat, p.lng, zoom)
    expect(Math.abs(x - c.x)).toBeLessThanOrEqual(175 - 30)
    expect(y - c.y).toBeGreaterThanOrEqual(-120 + 31)
    expect(y - c.y).toBeLessThanOrEqual(120)
  }
  expect(zoom).toBe(14)
  expect(pickFitView(points.slice(0, 1), { width: 350, height: 240 }).zoom).toBe(17)
})
