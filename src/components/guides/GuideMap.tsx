import { X } from 'lucide-react'
import { useState } from 'react'
import { GuideLotLink } from '@/components/guides/GuideLotLink'
import { DestinationMap } from '@/components/near/DestinationMap'
import { guideHourlyFee } from '@/lib/guide-fees'
import type { Destination, DestinationLot } from '@/types/parking'

/** 비교한 주차장만 올린 요금 지도. 핀을 누르면 바로 아래에 요약이 뜬다 */
export function GuideMap({ dest, lots }: { dest: Destination; lots: DestinationLot[] }) {
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const selected = lots.find((dl) => dl.lot.id === selectedId)
  const { lat, lng } = dest
  if (lat === null || lng === null) return null
  const fee = selected && guideHourlyFee(selected)
  return (
    <div className="flex flex-col gap-2">
      <DestinationMap
        // 보던 위치를 역 페이지의 지도와 섞지 않는다
        place={{ id: `guide-${dest.id}`, name: dest.name, lat, lng }}
        lots={lots}
        selectedId={selectedId}
        onSelect={setSelectedId}
        fit
      />
      <div aria-live="polite">
        {selected && fee ? (
          <div className="flex items-start gap-1 border-b border-zinc-100">
            <div className="flex min-w-0 flex-1 flex-col gap-0.5 py-3 tabular-nums">
              <GuideLotLink id={selected.lot.id} name={selected.lot.name} />
              <p className="m-0 text-[18px] font-extrabold leading-[1.4] text-ink">
                {fee.fee !== null && fee.fee > 0 && '1시간 '}
                {fee.text}
              </p>
              <p className="m-0 text-[14px] leading-[1.5] text-ink-2">
                {[`도보 ${selected.walkMinutes}분`, `${selected.distanceM}m`, fee.detail]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            </div>
            <button
              type="button"
              aria-label="선택한 주차장 닫기"
              onClick={() => setSelectedId(null)}
              className="inline-flex size-11 shrink-0 cursor-pointer items-center justify-center text-muted-foreground hover:text-ink"
            >
              <X className="size-5" />
            </button>
          </div>
        ) : (
          <p className="m-0 text-[14px] text-muted-foreground">
            핀의 금액은 1시간 요금입니다. 누르면 주차장 정보가 나옵니다.
          </p>
        )}
      </div>
    </div>
  )
}
