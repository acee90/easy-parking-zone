import { Link } from '@tanstack/react-router'
import { ChevronRight } from 'lucide-react'
import { medianHourlyFee } from '@/lib/near/hourly-fee'
import type { Destination, DestinationLot } from '@/types/parking'

/**
 * 목적지 페이지 머리 (#166)
 *
 * H1 은 검색어 그대로("석촌역 근처 주차장")다. 첫 화면에서 비교가 시작되도록 두 줄로 끝낸다.
 */
export function DestinationHero({ dest, lots }: { dest: Destination; lots: DestinationLot[] }) {
  const median = medianHourlyFee(lots.map(({ lot }) => lot))

  return (
    <div className="flex flex-col gap-1">
      <nav
        aria-label="breadcrumb"
        className="flex flex-wrap items-center gap-1 text-[13px] text-muted-foreground"
      >
        <Link
          to="/near"
          className="-my-2.5 inline-flex min-h-11 items-center transition-colors hover:text-foreground hover:underline"
        >
          목적지별 주차장
        </Link>
        <ChevronRight className="size-3 shrink-0" />
        <span className="font-medium text-foreground">{dest.name}</span>
      </nav>
      <h1 className="m-0 text-[26px] font-extrabold leading-[1.25] tracking-[-0.02em] break-keep text-ink">
        {dest.name} 근처 주차장 {dest.lotCount}곳
      </h1>
      <p className="m-0 text-[14px] tabular-nums text-ink-2">
        반경 1km
        {median &&
          ` · 1시간 요금을 아는 유료 ${median.count}곳의 중간값 ${median.fee.toLocaleString('ko-KR')}원`}
      </p>
    </div>
  )
}
