import { Link } from '@tanstack/react-router'
import { ChevronRight, MapPin, ParkingSquare } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { QuickRating } from '@/components/QuickRating'
import { getDifficultyLabel, getDistance } from '@/lib/geo-utils'
import { pricingLabel } from '@/lib/parking-display'
import { PARKING_REGIONS } from '@/lib/parking-regions'
import { getVerifiedParkingGuide } from '@/lib/verified-parking-guides'
import type { ParkingLot } from '@/types/parking'

const PAGE_SIZE = 20

interface ParkingSidebarProps {
  parkingLots: ParkingLot[]
  selectedLotId: string | null
  hoveredLotId?: string | null
  onSelect: (lot: ParkingLot) => void
  onHover: (lotId: string | null) => void
  userLat?: number
  userLng?: number
  userLocated?: boolean
  mapCenter?: { lat: number; lng: number } | null
}

function difficultyColor(score: number | null) {
  if (score === null) return 'bg-gray-400'
  if (score >= 4.0) return 'bg-green-500'
  if (score >= 2.5) return 'bg-yellow-500'
  if (score >= 1.5) return 'bg-orange-500'
  return 'bg-red-500'
}

export function ParkingSidebar({
  parkingLots,
  selectedLotId,
  onSelect,
  hoveredLotId,
  onHover,
  userLat,
  userLng,
  userLocated,
  mapCenter,
}: ParkingSidebarProps) {
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)

  // parkingLots 가 바뀌면(지도 이동) 「더 보기」로 늘린 표시 개수를 처음으로 되돌린다 (D-6).
  // 예전엔 deps 가 [] 라 주석과 달리 한 번도 초기화되지 않았다.
  // biome-ignore lint/correctness/useExhaustiveDependencies: parkingLots 변경 자체가 트리거다
  useEffect(() => {
    setVisibleCount(PAGE_SIZE)
  }, [parkingLots])

  // 거리 기준점: 지도 중심 > 유저 위치 (지도를 이동하면 목록도 재정렬)
  const refLat = mapCenter?.lat ?? (userLocated ? userLat : undefined)
  const refLng = mapCenter?.lng ?? (userLocated ? userLng : undefined)

  // 거리순 정렬 (유저/지도 중심 기준). 거리 정보 없으면 난이도 점수로 폴백.
  const sortedLots = useMemo(() => {
    const withDistance = parkingLots.map((lot) => ({
      lot,
      distance:
        refLat != null && refLng != null ? getDistance(refLat, refLng, lot.lat, lot.lng) : null,
    }))

    withDistance.sort((a, b) => {
      if (a.distance !== null && b.distance !== null) {
        return a.distance - b.distance
      }
      return (b.lot.difficulty.score ?? -1) - (a.lot.difficulty.score ?? -1)
    })

    return withDistance
  }, [parkingLots, refLat, refLng])

  // 선택된 주차장이 visibleCount 밖이면 확장
  const selectedIdx = selectedLotId ? sortedLots.findIndex((s) => s.lot.id === selectedLotId) : -1
  const effectiveCount = selectedIdx >= visibleCount ? selectedIdx + 1 : visibleCount

  const visibleLots = sortedLots.slice(0, effectiveCount)
  const hasMore = effectiveCount < sortedLots.length

  // 마커 클릭 시 리스트 자동 스크롤
  const itemRefs = useRef<Map<string, HTMLButtonElement>>(new Map())
  useEffect(() => {
    if (!selectedLotId) return
    const el = itemRefs.current.get(selectedLotId)
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    }
  }, [selectedLotId])

  return (
    <aside className="w-full h-full flex-col bg-white/95 backdrop-blur-sm flex overflow-hidden">
      <div className="flex-1 overflow-y-auto">
        {sortedLots.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-muted-foreground text-sm px-4 text-center">
            <ParkingSquare className="size-8 mb-2 opacity-30" />
            <p>현재 지도 영역에</p>
            <p>주차장이 없습니다</p>
          </div>
        ) : (
          <>
            {visibleLots.map(({ lot, distance }) => {
              const selected = lot.id === selectedLotId
              const hovered = lot.id === hoveredLotId
              const label = getDifficultyLabel(lot.difficulty.score)
              const feeLabel = pricingLabel(getVerifiedParkingGuide(lot.id)?.pricing ?? lot.pricing)

              return (
                // 행 전체는 <button> 이라 안에 별점(버튼 10개)을 넣을 수 없다 — 형제로 둔다
                <div key={lot.id} className="border-b border-gray-100">
                  <button
                    type="button"
                    ref={(el) => {
                      if (el) itemRefs.current.set(lot.id, el)
                      else itemRefs.current.delete(lot.id)
                    }}
                    className={`w-full text-left px-4 py-3 hover:bg-primary/5 transition-colors cursor-pointer flex items-center gap-2 ${
                      selected
                        ? 'bg-primary/5 border-l-2 border-l-primary'
                        : hovered
                          ? 'bg-primary/5'
                          : ''
                    }`}
                    onClick={() => onSelect(lot)}
                    onMouseEnter={() => onHover(lot.id)}
                    onMouseLeave={() => onHover(null)}
                    aria-label={`${lot.name} 상세보기`}
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <div
                          className={`size-2.5 rounded-full shrink-0 ${difficultyColor(lot.difficulty.score)}`}
                        />
                        <span className="font-medium text-base truncate flex-1">{lot.name}</span>
                      </div>

                      <div className="flex items-center gap-1.5 mb-1.5">
                        <MapPin className="size-3 text-muted-foreground shrink-0" />
                        <span className="text-sm text-muted-foreground truncate">
                          {lot.address}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 text-sm">
                        {/* 점수가 없으면 「데이터 없음」 배지 대신 아래 별점 입력을 보여준다 (D-1·A-6) */}
                        {lot.difficulty.score !== null && (
                          <span className="px-1.5 py-0.5 rounded bg-gray-100 text-gray-700">
                            {label}
                          </span>
                        )}
                        {feeLabel && (
                          <span
                            className={`px-1.5 py-0.5 rounded ${
                              feeLabel === '무료'
                                ? 'bg-green-50 text-green-700'
                                : 'bg-gray-100 text-gray-600'
                            }`}
                          >
                            {feeLabel}
                          </span>
                        )}
                        {lot.totalSpaces > 0 && (
                          <span className="text-muted-foreground">{lot.totalSpaces}면</span>
                        )}
                        {distance !== null && (
                          <span className="text-muted-foreground ml-auto">
                            {distance < 1
                              ? `${Math.round(distance * 1000)}m`
                              : `${distance.toFixed(1)}km`}
                          </span>
                        )}
                      </div>
                    </div>
                    {selected && (
                      <span
                        aria-hidden="true"
                        className="flex shrink-0 items-center gap-0.5 rounded-full bg-primary py-1 pr-1.5 pl-2.5 text-xs font-semibold text-primary-foreground"
                      >
                        상세보기
                        <ChevronRight className="size-3.5" />
                      </span>
                    )}
                  </button>
                  {lot.difficulty.score === null && (
                    <div className="px-4 pb-3 pl-[34px]">
                      <QuickRating parkingLotId={lot.id} event="inline_rating_submitted" />
                    </div>
                  )}
                </div>
              )
            })}
            {hasMore && (
              <button
                type="button"
                className="w-full py-3 text-sm text-primary hover:bg-primary/5 transition-colors cursor-pointer font-medium"
                onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
              >
                더 보기 ({sortedLots.length - effectiveCount}개 남음)
              </button>
            )}
          </>
        )}
        <RegionHubLinks />
      </div>
    </aside>
  )
}

/**
 * 지역 허브 17개로 가는 링크. 지도 홈의 원본 HTML 은 38단어에 지역 링크가 0개라
 * Google 이 허브를 「참조 페이지 없음」으로 보고 색인하지 않았다 (2026-09-14 GSC).
 * 목록 끝에 두어 SSR HTML 에 항상 들어가게 한다.
 */
function RegionHubLinks() {
  return (
    <nav aria-label="지역별 주차장" className="border-t px-4 py-3">
      <p className="mb-1.5 text-xs font-semibold text-muted-foreground">지역별 주차장</p>
      <div className="flex flex-wrap gap-x-2.5 gap-y-1 text-xs text-muted-foreground">
        {PARKING_REGIONS.map((region) => (
          <Link
            key={region.label}
            to="/wiki/region/$region"
            params={{ region: region.label }}
            className="transition-colors hover:text-foreground hover:underline"
          >
            {region.label}
          </Link>
        ))}
      </div>
    </nav>
  )
}
