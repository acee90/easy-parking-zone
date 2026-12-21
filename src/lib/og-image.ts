const SITE_URL = 'https://easy-parking.xyz'
const EARTH_RADIUS_M = 6371000
const DEG_TO_RAD = Math.PI / 180

export interface GeoPoint {
  lat: number
  lng: number
}

export interface PinInput extends GeoPoint {
  isFree?: boolean
}

export interface ProjectedPin {
  x: number
  y: number
  distanceM: number
  isFree: boolean
}

export function guideOgImagePath(slug: string): string {
  return `/api/og/guide/${encodeURIComponent(slug)}.png`
}

export function destinationOgImagePath(destId: string): string {
  return `/api/og/near/${encodeURIComponent(destId)}.png`
}

export function parkingOgImagePath(lotId: string): string {
  return `/api/og/wiki/${encodeURIComponent(lotId)}.png`
}

export function getGuideOgImageUrl(slug: string): string {
  return `${SITE_URL}${guideOgImagePath(slug)}`
}

export function getDestinationOgImageUrl(destId: string): string {
  return `${SITE_URL}${destinationOgImagePath(destId)}`
}

export function getParkingOgImageUrl(lotId: string): string {
  return `${SITE_URL}${parkingOgImagePath(lotId)}`
}

export function isValidCoord(point: GeoPoint): boolean {
  if (!Number.isFinite(point.lat) || !Number.isFinite(point.lng)) return false
  if (point.lat === 0 && point.lng === 0) return false
  return Math.abs(point.lat) <= 90 && Math.abs(point.lng) <= 180
}

/**
 * 중심 좌표 기준 반경 안의 주변 주차장 핀을 정사각형 SVG 좌표계로 투영한다.
 * equirectangular 근사를 사용해 Workers CPU 부담 없이 수 km 범위를 정밀하게 표현한다.
 */
export function projectPins(
  center: GeoPoint,
  pins: PinInput[],
  options: { size?: number; radiusM?: number; padding?: number; maxPins?: number } = {},
): ProjectedPin[] {
  const size = options.size ?? 380
  const radiusM = options.radiusM ?? 1000
  const padding = options.padding ?? 24
  const maxPins = options.maxPins ?? 24

  if (!isValidCoord(center) || size <= padding * 2 || radiusM <= 0 || maxPins <= 0) {
    return []
  }

  const half = size / 2
  const scale = (half - padding) / radiusM
  const cosLat = Math.cos(center.lat * DEG_TO_RAD)

  return pins
    .filter(isValidCoord)
    .map((pin) => {
      const dxM = (pin.lng - center.lng) * DEG_TO_RAD * EARTH_RADIUS_M * cosLat
      const dyM = (pin.lat - center.lat) * DEG_TO_RAD * EARTH_RADIUS_M
      const distanceM = Math.hypot(dxM, dyM)
      const x = Math.min(size - padding, Math.max(padding, half + dxM * scale))
      const y = Math.min(size - padding, Math.max(padding, half - dyM * scale))
      return {
        x: Math.round(x * 10) / 10,
        y: Math.round(y * 10) / 10,
        distanceM: Math.round(distanceM),
        isFree: Boolean(pin.isFree),
      }
    })
    .sort((a, b) => a.distanceM - b.distanceM)
    .slice(0, maxPins)
}
