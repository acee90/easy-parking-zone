import { describe, expect, it } from 'vitest'
import {
  destinationOgImagePath,
  getDestinationOgImageUrl,
  getGuideOgImageUrl,
  getParkingOgImageUrl,
  guideOgImagePath,
  isValidCoord,
  parkingOgImagePath,
  projectPins,
} from './og-image'

describe('OG 이미지 URL 헬퍼', () => {
  it('유형별 경로와 절대 URL을 만든다', () => {
    expect(guideOgImagePath('seongsu-station')).toBe('/api/og/guide/seongsu-station.png')
    expect(destinationOgImagePath('D-0152')).toBe('/api/og/near/D-0152.png')
    expect(parkingOgImagePath('KA-1869470080')).toBe('/api/og/wiki/KA-1869470080.png')
    expect(getGuideOgImageUrl('seongsu-station')).toBe(
      'https://easy-parking.xyz/api/og/guide/seongsu-station.png',
    )
    expect(getDestinationOgImageUrl('D-0152')).toBe(
      'https://easy-parking.xyz/api/og/near/D-0152.png',
    )
    expect(getParkingOgImageUrl('KA-1869470080')).toBe(
      'https://easy-parking.xyz/api/og/wiki/KA-1869470080.png',
    )
  })
})

describe('projectPins', () => {
  it('유효하지 않은 좌표를 걸러내고 거리순으로 정렬·클램핑한다', () => {
    expect(isValidCoord({ lat: 0, lng: 0 })).toBe(false)
    expect(isValidCoord({ lat: Number.NaN, lng: 127 })).toBe(false)
    expect(isValidCoord({ lat: 37.54, lng: 127.05 })).toBe(true)

    const center = { lat: 37.544569, lng: 127.055982 }
    const result = projectPins(
      center,
      [
        { lat: 0, lng: 0, isFree: true },
        { lat: 37.544569, lng: 127.055982, isFree: false }, // 중심
        { lat: 37.544569, lng: 127.06728, isFree: true }, // 동쪽 약 1km
        { lat: 37.59, lng: 127.055982, isFree: false }, // 북쪽 멀리 → padding 으로 클램핑
      ],
      { size: 380, radiusM: 1000, padding: 24, maxPins: 2 },
    )

    expect(result).toHaveLength(2)
    expect(result[0]).toMatchObject({ x: 190, y: 190, distanceM: 0, isFree: false })
    expect(result[1]?.x).toBeGreaterThan(300)
    expect(result[1]?.x).toBeLessThanOrEqual(356)
    expect(result[1]?.isFree).toBe(true)
  })

  it('중심 좌표가 무효하면 빈 배열을 반환한다', () => {
    expect(projectPins({ lat: 0, lng: 0 }, [{ lat: 37.5, lng: 127 }])).toEqual([])
  })
})
