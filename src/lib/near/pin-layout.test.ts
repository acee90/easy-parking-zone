import { describe, expect, it } from 'vitest'
import { pickInitialZoom, pickLabeledPins } from './pin-layout'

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
