import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { FilterChip } from '@/components/ui/filter-chip'
import { makeParkingSlug } from '@/lib/slug'

export interface LotLink {
  id: string
  name: string
  address: string
  /** '노외 · 98면'처럼 아는 값만 이은 문구 */
  facts: string
  /** 1시간 요금(원). 계산할 수 없으면 null 이고, 싼 순에서 뒤로 간다 */
  fee: number | null
  feeText: string
  feeDetail?: string
  /** 무료라고 확인된 곳 */
  free: boolean
  /** 무료로 표기됐지만 이용 조건을 모르는 곳 */
  unconfirmedFree: boolean
}

interface View {
  sort: 'spaces' | 'cheap'
  freeOnly: boolean
  expanded: boolean
}

const DEFAULT_VIEW: View = { sort: 'spaces', freeOnly: false, expanded: false }

/** 상세페이지에 다녀와도 정렬과 펼침이 그대로여야 비교를 이어 갈 수 있다. 버튼을 눌러야만 채워져 서버에서는 늘 비어 있다 */
const lastViews = new Map<string, View>()

/** 처음에 펼쳐 두는 수. 많은 시군구는 200곳이 넘는다 */
export const INITIAL_LOT_LINKS = 20

/**
 * 주차장 상세 링크 목록. lots는 주차면이 많은 순서로 받는다.
 * 접힌 줄도 HTML에는 남긴다. 검색엔진이 이 링크로 상세페이지를 찾는다.
 */
export function LotLinkList({ viewKey, lots }: { viewKey: string; lots: LotLink[] }) {
  const [view, setView] = useState<View>(() => lastViews.get(viewKey) ?? DEFAULT_VIEW)
  const { sort, freeOnly, expanded } = view
  const updateView = (patch: Partial<View>) => {
    const next = { ...view, ...patch }
    lastViews.set(viewKey, next)
    setView(next)
  }

  const filtered = freeOnly ? lots.filter((lot) => lot.free) : lots
  const shown =
    sort === 'cheap'
      ? [...filtered].sort((a, b) => {
          const fa = a.fee ?? Infinity
          const fb = b.fee ?? Infinity
          return fa === fb ? 0 : fa - fb
        })
      : filtered
  const restCount = expanded ? 0 : Math.max(0, shown.length - INITIAL_LOT_LINKS)
  const freeCount = lots.filter((lot) => lot.free).length
  const unconfirmedCount = lots.filter((lot) => lot.unconfirmedFree).length

  return (
    <div className="flex flex-col gap-3 rounded-[10px] bg-white px-5 py-4">
      {lots.length > 1 && (
        <div className="flex flex-wrap gap-1.5">
          <FilterChip pressed={sort === 'spaces'} onClick={() => updateView({ sort: 'spaces' })}>
            주차면 많은 순
          </FilterChip>
          <FilterChip pressed={sort === 'cheap'} onClick={() => updateView({ sort: 'cheap' })}>
            싼 순
          </FilterChip>
          {freeCount > 0 && (
            <FilterChip pressed={freeOnly} onClick={() => updateView({ freeOnly: !freeOnly })}>
              무료 {freeCount}곳
            </FilterChip>
          )}
        </div>
      )}
      <ul
        aria-label="주차장 목록, 오른쪽 금액은 1시간 요금"
        className="m-0 flex list-none flex-col p-0"
      >
        {shown.map((lot, index) => (
          <li
            key={lot.id}
            hidden={!expanded && index >= INITIAL_LOT_LINKS}
            className="border-t border-zinc-100 first:border-t-0"
          >
            <Link
              to="/wiki/$slug"
              params={{ slug: makeParkingSlug(lot.name, lot.id) }}
              className="group flex min-h-11 flex-col gap-0.5 break-keep py-3 [overflow-wrap:anywhere] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="flex items-start justify-between gap-3">
                <span className="min-w-0 text-[16px] font-bold leading-[1.4] text-ink group-hover:text-primary">
                  {lot.name}
                </span>
                {lot.fee !== null ? (
                  <span
                    className={`shrink-0 text-[17px] font-extrabold tabular-nums ${lot.fee === 0 ? 'text-good' : 'text-ink'}`}
                  >
                    {lot.fee > 0 && (
                      <span className="text-[13px] font-medium text-muted-foreground">1시간 </span>
                    )}
                    {lot.feeText}
                  </span>
                ) : (
                  <span className="shrink-0 pt-0.5 text-[14px] font-semibold tabular-nums text-ink-2">
                    {lot.feeText}
                  </span>
                )}
              </span>
              <span className="text-[14px] text-ink-2">{lot.address}</span>
              <span className="text-[13px] tabular-nums text-muted-foreground">
                {[lot.facts, lot.feeDetail].filter(Boolean).join(' · ')}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {restCount > 0 && (
        <button
          type="button"
          onClick={() => updateView({ expanded: true })}
          className="min-h-12 w-full cursor-pointer rounded-lg bg-zinc-100 px-4 text-[15px] font-semibold text-ink transition-colors hover:text-primary"
        >
          나머지 {restCount}곳 더 보기
        </button>
      )}
      <p className="m-0 text-[13px] leading-[1.6] text-muted-foreground">
        금액은 할인 전 1시간 요금입니다. 요금은 바뀔 수 있으니 현장 안내를 확인하세요.
        {unconfirmedCount > 0 &&
          ` 「무료 표기」 ${unconfirmedCount}곳은 이용객 전용이거나 요금이 빠졌을 수 있습니다.`}
      </p>
    </div>
  )
}
