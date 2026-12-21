import type { DestinationLink } from '@/types/parking'
import { distanceMeters } from './gate'

export type DestinationPoint = Omit<DestinationLink, 'distanceM'> & { lat: number; lng: number }

/** 기준 목적지에서 가까운 다른 목적지. 좌표가 없는 곳과 자기 자신은 뺀다. */
export function nearestDestinations(
  points: DestinationPoint[],
  originId: string,
  limit: number,
): DestinationLink[] {
  const origin = points.find((p) => p.id === originId)
  if (!origin || !Number.isFinite(origin.lat) || !Number.isFinite(origin.lng)) return []
  return points
    .filter((p) => p.id !== originId && Number.isFinite(p.lat) && Number.isFinite(p.lng))
    .map(({ lat, lng, ...rest }) => ({
      ...rest,
      distanceM: Math.round(distanceMeters(origin.lat, origin.lng, lat, lng)),
    }))
    .sort((a, b) => a.distanceM - b.distanceM || a.id.localeCompare(b.id))
    .slice(0, limit)
}
