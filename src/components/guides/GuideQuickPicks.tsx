import { CalendarClock, MapPin, Timer } from 'lucide-react'
import type { QuickPick, QuickRole } from '@/lib/guide-fees'

const ROLES: Record<QuickRole, { label: string; Icon: typeof MapPin }> = {
  near: { label: '가장 가까움', Icon: MapPin },
  short: { label: '1시간 최저', Icon: Timer },
  long: { label: '4시간 최저', Icon: CalendarClock },
}

const won = (n: number) => `${n.toLocaleString('ko-KR')}원`

export const pickAnchor = (lotId: string) => `pick-${lotId}`
export const feeAnchor = (lotId: string) => `fee-${lotId}`

/** 첫 화면의 추천 카드. 누르면 아래의 자세한 설명으로 내려간다 */
export function GuideQuickPicks({
  quick,
  total,
  pickIds,
}: {
  quick: QuickPick[]
  total: number
  /** 아래 「상황별 추천」에 설명이 있는 곳. 없으면 요금 막대로 내려간다 */
  pickIds: string[]
}) {
  if (quick.length === 0) return null
  return (
    <div className="flex flex-col gap-2">
      <ul className="m-0 flex list-none flex-col divide-y divide-zinc-100 border-y border-zinc-100 p-0">
        {quick.map(({ dl, roles, fee1h, fee4h, nearerUnpriced }) => {
          const { Icon } = ROLES[roles[0]]
          // 4시간 최저로만 뽑힌 곳은 그 근거인 4시간 요금을 크게 보여 준다
          const long = roles.length === 1 && roles[0] === 'long' && fee4h !== null
          return (
            <li key={dl.lot.id}>
              <a
                href={`#${pickIds.includes(dl.lot.id) ? pickAnchor(dl.lot.id) : feeAnchor(dl.lot.id)}`}
                className="group flex items-center gap-3 py-3.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent-tint text-accent-ink">
                  <Icon aria-hidden="true" className="size-5" />
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-[14px] font-bold text-accent-ink">
                    {nearerUnpriced && '요금을 아는 곳 중 '}
                    {roles.map((r) => ROLES[r].label).join(' · ')}
                  </span>
                  <span className="text-[18px] font-bold leading-[1.35] text-ink group-hover:text-primary">
                    {dl.lot.name}
                  </span>
                  <span className="text-[14px] tabular-nums text-ink-2">
                    도보 {dl.walkMinutes}분 · {dl.distanceM}m
                  </span>
                </span>
                <span className="flex shrink-0 flex-col items-end tabular-nums">
                  <span className="text-[14px] text-muted-foreground">
                    {long ? '4시간' : '1시간'}
                  </span>
                  <strong className="text-[18px] font-extrabold leading-[1.35] text-ink">
                    {won(long ? fee4h : fee1h)}
                  </strong>
                </span>
              </a>
            </li>
          )
        })}
      </ul>
      <p className="m-0 text-[14px] leading-[1.5] text-muted-foreground">
        비교한 {total}곳 중 요금을 계산할 수 있는 유료 주차장에서 골랐습니다. 할인 전 요금이고,
        이용객 전용일 수 있는 건물 부설 주차장은 뺐습니다.
      </p>
    </div>
  )
}
