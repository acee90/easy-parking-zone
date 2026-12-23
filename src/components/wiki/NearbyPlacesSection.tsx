import {
  Coffee,
  Hospital,
  type LucideIcon,
  MapPin,
  ShoppingBasket,
  Ticket,
  Trees,
  Utensils,
} from 'lucide-react'
import { SectionShell } from '@/components/wiki/SectionShell'
import type { NearbyPlaceInfo } from '@/types/parking'

const CATEGORY_META: Record<string, { icon: LucideIcon; label: string }> = {
  cafe: { icon: Coffee, label: '카페' },
  restaurant: { icon: Utensils, label: '맛집' },
  park: { icon: Trees, label: '공원' },
  tourist: { icon: Ticket, label: '관광' },
  market: { icon: ShoppingBasket, label: '시장' },
  hospital: { icon: Hospital, label: '병원' },
  etc: { icon: MapPin, label: '기타' },
}

export function NearbyPlacesSection({ places }: { places: NearbyPlaceInfo[] }) {
  if (places.length === 0) return null

  return (
    <SectionShell
      title="여기 주차하고 가볼 곳"
      sub={`${places.length}곳`}
      note="자체 주차가 어려워 이 주차장을 이용하면 좋은 주변 장소입니다."
    >
      <ul className="m-0 flex list-none flex-col divide-y divide-zinc-100 p-0">
        {places.map((place) => {
          const meta = CATEGORY_META[place.category] ?? CATEGORY_META.etc
          return (
            <li key={place.id} className="flex items-start gap-3 py-3">
              {place.thumbnailUrl ? (
                <img
                  src={place.thumbnailUrl}
                  alt=""
                  className="size-14 shrink-0 rounded-lg object-cover"
                  loading="lazy"
                />
              ) : (
                <span
                  aria-hidden="true"
                  className="flex size-14 shrink-0 items-center justify-center text-ink-2"
                >
                  <meta.icon className="size-6" />
                </span>
              )}
              <div className="min-w-0 break-keep [overflow-wrap:anywhere]">
                <p className="m-0 text-[17px] font-bold leading-[1.4] text-ink">{place.name}</p>
                <p className="m-0 text-[14px] text-muted-foreground">
                  {meta.label} · {place.mentionCount}개 블로그에서 언급
                </p>
                {place.tip && (
                  <p className="m-0 mt-0.5 text-[14px] leading-[1.55] text-ink-2">{place.tip}</p>
                )}
              </div>
            </li>
          )
        })}
      </ul>
    </SectionShell>
  )
}
