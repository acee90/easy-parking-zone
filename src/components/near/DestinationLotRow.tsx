import { Link } from '@tanstack/react-router'
import { getDifficultyIcon, getEvidencedScore } from '@/lib/geo-utils'
import { hourlyFee, isMechanicalParking, isStreetParking } from '@/lib/near/hourly-fee'
import { makeParkingSlug } from '@/lib/slug'
import { getVerifiedParkingGuide } from '@/lib/verified-parking-guides'
import type { DestinationLot } from '@/types/parking'

/** 비교 목록 한 줄. 줄 전체가 상세페이지로 가는 링크이고, 값이 있는 것만 쓴다 */
export function DestinationLotRow({ dl }: { dl: DestinationLot }) {
  const { lot } = dl
  const { fee, text, detail } = hourlyFee(lot)
  const score = getEvidencedScore(lot.difficulty)
  const street = isStreetParking(lot)
  const verified = getVerifiedParkingGuide(lot.id)
  const facts = [
    `${dl.distanceM}m`,
    `도보 ${dl.walkMinutes}분`,
    street ? '노상' : lot.type,
    isMechanicalParking(lot) ? '기계식' : null,
    lot.totalSpaces > 0 ? `${lot.totalSpaces.toLocaleString('ko-KR')}면` : null,
    score !== null ? `${getDifficultyIcon(score)} ${score.toFixed(1)}` : null,
  ].filter(Boolean)

  return (
    <Link
      to="/wiki/$slug"
      params={{ slug: makeParkingSlug(lot.name, lot.id) }}
      className="group flex min-h-11 flex-col gap-0.5 py-3.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span className="flex items-start justify-between gap-3">
        <span className="line-clamp-2 min-w-0 [overflow-wrap:anywhere] text-[17px] font-bold leading-[1.4] break-keep text-ink group-hover:text-primary">
          {lot.name}
        </span>
        {fee !== null ? (
          <span
            className={`shrink-0 text-[20px] font-extrabold leading-[1.2] tabular-nums ${fee === 0 ? 'text-good' : 'text-ink'}`}
          >
            {fee > 0 && (
              <span className="text-[13px] font-medium text-muted-foreground">1시간 </span>
            )}
            {text}
          </span>
        ) : (
          <span className="shrink-0 pt-0.5 text-[14px] font-semibold tabular-nums text-ink-2">
            {text}
          </span>
        )}
      </span>
      <span className="text-[14px] leading-[1.5] tabular-nums text-ink-2">{facts.join(' · ')}</span>
      {(detail || street || verified) && (
        <span className="text-[13px] leading-[1.5] tabular-nums text-muted-foreground">
          {verified && <span className="font-semibold text-good">공식 확인 </span>}
          {[detail, street ? '평행주차일 수 있음' : null].filter(Boolean).join(' · ')}
        </span>
      )}
    </Link>
  )
}
