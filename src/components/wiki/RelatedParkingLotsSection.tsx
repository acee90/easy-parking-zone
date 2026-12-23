import { Link } from '@tanstack/react-router'
import { ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { SectionShell } from '@/components/wiki/SectionShell'
import { getDistance } from '@/lib/geo-utils'
import { hourlyFee } from '@/lib/near/hourly-fee'
import { formatDistanceLabel } from '@/lib/parking-display'
import { walkMinutes } from '@/lib/parking-fee'
import { makeParkingSlug } from '@/lib/slug'
import type { ParkingLot } from '@/types/parking'

const INITIAL_LOTS = 4

/** 값과 단위 설명. 요금 기준은 첫 화면·역 페이지와 같은 1시간 요금이다 */
function Fee({ lot }: { lot: ParkingLot }) {
  const { fee, text } = hourlyFee(lot)
  if (fee === null) {
    return <span className="shrink-0 pt-0.5 text-[14px] font-semibold text-ink-2">{text}</span>
  }
  return (
    <span
      className={`shrink-0 text-[18px] font-extrabold tabular-nums ${fee === 0 ? 'text-good' : 'text-ink'}`}
    >
      {text}
    </span>
  )
}

/** 1시간 요금을 같은 눈금의 막대로 견준다. 값은 옆에 글로 있어 막대는 읽어 주지 않는다 */
function FeeBar({ lot, max, current }: { lot: ParkingLot; max: number; current?: boolean }) {
  const { fee } = hourlyFee(lot)
  if (!fee || max === 0) return null
  return (
    <span
      aria-hidden="true"
      className={`my-1 block h-3 min-w-1 rounded-r-[4px] ${current ? 'bg-ink' : 'bg-primary'}`}
      style={{ width: `${((fee / max) * 100).toFixed(1)}%` }}
    />
  )
}

function Row({ from, lot, max }: { from: ParkingLot; lot: ParkingLot; max: number }) {
  const km = getDistance(from.lat, from.lng, lot.lat, lot.lng)
  const { detail, fee } = hourlyFee(lot)
  const facts = [
    formatDistanceLabel(km),
    `도보 ${walkMinutes(km)}분`,
    lot.type,
    lot.totalSpaces > 0 ? `${lot.totalSpaces.toLocaleString('ko-KR')}면` : null,
  ].filter(Boolean)
  return (
    <li>
      <Link
        to="/wiki/$slug"
        params={{ slug: makeParkingSlug(lot.name, lot.id) }}
        className="group flex min-h-14 items-center gap-2 py-3"
      >
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="flex items-start justify-between gap-3">
            <span className="min-w-0 text-[17px] font-bold leading-[1.4] break-keep text-ink [overflow-wrap:anywhere] group-hover:text-primary">
              {lot.name}
            </span>
            <Fee lot={lot} />
          </span>
          <FeeBar lot={lot} max={max} />
          <span className="text-[14px] tabular-nums text-ink-2">{facts.join(' · ')}</span>
          {/* 1시간 요금이 있으면 산식은 상세페이지에서 본다. 값이 없을 때만 이유를 적는다 */}
          {detail && !fee && (
            <span className="text-[14px] tabular-nums text-muted-foreground">{detail}</span>
          )}
        </span>
        <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-primary" />
      </Link>
    </li>
  )
}

/** 주변 주차장 비교. 첫 줄은 지금 보는 주차장이라 아래 값이 싼지 비싼지 바로 견줄 수 있다 */
export function RelatedParkingLotsSection({
  lot,
  lots,
  tinted,
}: {
  lot: ParkingLot
  lots: ParkingLot[]
  /** 요금 구역이 없는 화면에서 옅은 바탕을 대신 맡는다 */
  tinted?: boolean
}) {
  const [open, setOpen] = useState(false)
  if (lots.length === 0) return null
  const rest = lots.slice(INITIAL_LOTS)
  // 접혀서 안 보이는 비싼 곳 때문에 막대가 짧아지지 않게, 보이는 줄끼리 견준다
  const shown = open ? lots : lots.slice(0, INITIAL_LOTS)
  const max = Math.max(0, ...[lot, ...shown].map((item) => hourlyFee(item).fee ?? 0))

  return (
    <SectionShell title="주변과 요금 비교" sub="1시간 요금 · 직선거리" tinted={tinted}>
      <ul className="m-0 flex list-none flex-col divide-y divide-zinc-200/70 p-0">
        {/* 오른쪽 화살표 자리만큼 비워 막대 눈금을 아래 줄과 맞춘다 */}
        <li className="flex flex-col gap-0.5 pr-7 pb-3">
          <span className="flex items-start justify-between gap-3">
            <span className="min-w-0 text-[17px] font-bold leading-[1.4] break-keep text-ink [overflow-wrap:anywhere]">
              {lot.name}
            </span>
            <Fee lot={lot} />
          </span>
          <FeeBar lot={lot} max={max} current />
          <span className="text-[14px] font-semibold text-ink-2">지금 보는 곳</span>
        </li>
        {lots.slice(0, INITIAL_LOTS).map((related) => (
          <Row key={related.id} from={lot} lot={related} max={max} />
        ))}
      </ul>
      {rest.length > 0 && (
        <details
          onToggle={(event) => setOpen(event.currentTarget.open)}
          className="group/fold border-t border-zinc-200/70"
        >
          <summary className="flex min-h-12 cursor-pointer list-none items-center justify-center gap-1 text-[14px] font-semibold text-ink-2 hover:text-primary [&::-webkit-details-marker]:hidden">
            <span className="group-open/fold:hidden">나머지 {rest.length}곳 더 보기</span>
            <span className="hidden group-open/fold:inline">접기</span>
            <ChevronRight
              aria-hidden="true"
              className="size-4 rotate-90 group-open/fold:-rotate-90"
            />
          </summary>
          <ul className="m-0 flex list-none flex-col divide-y divide-zinc-200/70 border-t border-zinc-200/70 p-0">
            {rest.map((related) => (
              <Row key={related.id} from={lot} lot={related} max={max} />
            ))}
          </ul>
        </details>
      )}
    </SectionShell>
  )
}
