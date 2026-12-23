import { Link } from '@tanstack/react-router'
import { useMemo, useState } from 'react'
import { EstimatedFee, PricingCell } from '@/components/wiki/RelatedParkingLotsSection'
import { SectionShell } from '@/components/wiki/SectionShell'
import { isConfirmedFree, isUnconfirmedFree } from '@/lib/free-parking'
import { getDifficultyIcon, getEvidencedScore } from '@/lib/geo-utils'
import { isAllDayFree } from '@/lib/parking-fee'
import { makeParkingSlug } from '@/lib/slug'
import { estimateLotFee, getVerifiedParkingGuide } from '@/lib/verified-parking-guides'
import type { DestinationLot } from '@/types/parking'

type SortKey = 'near' | 'cheap' | 'easy' | 'free'

const TABS: { key: SortKey; label: string }[] = [
  { key: 'near', label: '가까운 순' },
  { key: 'cheap', label: '싼 순' },
  { key: 'easy', label: '쉬운 순' },
  { key: 'free', label: '무료만' },
]

function hasPricing(dl: DestinationLot): boolean {
  const p = dl.lot.pricing
  return p.isFree ? isAllDayFree(p) : p.baseTime > 0
}

/** 「싼 순」에 쓰는 요금. 조건을 모르는 무료 표기는 0원으로 치지 않고 요금 모름과 같이 뒤에 둔다 */
function sortFee({ lot }: DestinationLot): number | null {
  return isUnconfirmedFree(lot) ? null : estimateLotFee(lot, 60)
}

/** 처음에 펼쳐 두는 수. 도심은 한 역에 200곳이 넘는다 */
export const INITIAL_ROWS = 20

/** 「쉬운 순」 묶음. 후기로 어렵다고 확인된 곳(2.7점 미만)은 아직 모르는 곳보다 뒤에 둔다 */
function easyGroup(score: number | null): number {
  if (score === null) return 1
  return score >= 2.7 ? 0 : 2
}

export function sortLots(lots: DestinationLot[], key: SortKey): DestinationLot[] {
  const arr = [...lots]
  switch (key) {
    case 'near':
      return arr.sort((a, b) => a.distanceM - b.distanceM)
    case 'cheap':
      return arr.sort((a, b) => {
        const fa = sortFee(a)
        const fb = sortFee(b)
        if (fa === null && fb === null) return a.distanceM - b.distanceM
        if (fa === null) return 1
        if (fb === null) return -1
        return fa - fb || a.distanceM - b.distanceM
      })
    case 'easy':
      return arr.sort((a, b) => {
        const sa = getEvidencedScore(a.lot.difficulty)
        const sb = getEvidencedScore(b.lot.difficulty)
        return easyGroup(sa) - easyGroup(sb) || (sb ?? 0) - (sa ?? 0) || a.distanceM - b.distanceM
      })
    case 'free':
      return arr.filter((dl) => isConfirmedFree(dl.lot)).sort((a, b) => a.distanceM - b.distanceM)
  }
}

/**
 * 주변 주차장 비교표 (#166, 기획 12-6절 [2])
 *
 * 데스크톱은 테이블, 모바일은 카드다. 유입의 82% 가 모바일 네이버 검색이라
 * 가로 스크롤 테이블을 첫 화면에 둘 수 없다 (검토 4-2절).
 * 열 단위로 값이 전무하면 그 열을 없앤다. "확인 권장" 같은 문장으로 빈칸을 채우지 않는다.
 */
export function DestinationLotList({ lots }: { lots: DestinationLot[] }) {
  const [sort, setSort] = useState<SortKey>('near')
  const [expanded, setExpanded] = useState(false)
  const sorted = useMemo(() => sortLots(lots, sort), [lots, sort])
  const visible = expanded ? sorted : sorted.slice(0, INITIAL_ROWS)

  const anyPricing = lots.some(hasPricing)
  const anySpaces = lots.some((dl) => dl.lot.totalSpaces > 0)
  const anyScore = lots.some((dl) => getEvidencedScore(dl.lot.difficulty) !== null)
  const noPricingCount = lots.filter((dl) => !hasPricing(dl)).length
  const freeCount = lots.filter((dl) => isConfirmedFree(dl.lot)).length
  const unconfirmedCount = lots.filter((dl) => isUnconfirmedFree(dl.lot)).length
  const verified = lots.flatMap(({ lot }) => {
    const guide = getVerifiedParkingGuide(lot.id)
    return guide ? [{ lot, guide }] : []
  })

  return (
    <SectionShell title="주변 주차장 비교" sub={`${lots.length}곳 · 반경 1km`}>
      {verified.length > 0 && (
        <ul aria-label="공식 요금을 확인한 주차장" className="mb-4 space-y-3">
          {verified.map(({ lot, guide }) => (
            <li key={lot.id} className="text-sm leading-relaxed">
              <Link
                to="/wiki/$slug"
                params={{ slug: makeParkingSlug(lot.name, lot.id) }}
                className="font-bold text-ink hover:underline"
              >
                {lot.name}
              </Link>
              <p>{guide.summary}</p>
              <p className="tabular-nums">
                할인 전 1시간 <EstimatedFee lot={lot} /> · 2시간{' '}
                <EstimatedFee lot={lot} minutes={120} />
                {guide.estimateBasis && ` · ${guide.estimateBasis}`}
              </p>
              <a
                href={guide.source.url}
                className="text-xs text-primary underline underline-offset-2"
              >
                {guide.source.label}
              </a>{' '}
              <span className="text-xs text-muted-foreground">
                · <time dateTime={guide.checkedAt}>{guide.checkedAt}</time> 확인
              </span>
            </li>
          ))}
        </ul>
      )}
      <div className="mb-3 flex flex-wrap gap-1.5" role="tablist" aria-label="정렬">
        {TABS.filter(
          (t) => (t.key !== 'free' || freeCount > 0) && (t.key !== 'easy' || anyScore),
        ).map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={sort === t.key}
            onClick={() => setSort(t.key)}
            className={
              sort === t.key
                ? 'rounded-full bg-zinc-100 px-3 py-1 text-[12px] font-semibold text-ink'
                : 'rounded-full px-3 py-1 text-[12px] text-muted-foreground hover:text-ink'
            }
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* 모바일: 카드 목록 */}
      <ul className="m-0 flex list-none flex-col divide-y divide-zinc-100 p-0 md:hidden">
        {visible.map((dl) => {
          const { lot } = dl
          const score = getEvidencedScore(lot.difficulty)
          return (
            <li key={lot.id} className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0">
              <div className="flex items-baseline justify-between gap-2">
                <Link
                  to="/wiki/$slug"
                  params={{ slug: makeParkingSlug(lot.name, lot.id) }}
                  className="min-w-0 truncate text-[15px] font-bold text-ink hover:underline"
                >
                  {lot.name}
                </Link>
                <span className="shrink-0 text-[12.5px] tabular-nums text-muted-foreground">
                  {dl.distanceM}m · 도보 {dl.walkMinutes}분
                </span>
              </div>
              <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[13px] text-ink">
                {anyPricing && (
                  <span>
                    <PricingCell lot={lot} />
                  </span>
                )}
                {anyPricing && !lot.pricing.isFree && lot.pricing.baseTime > 0 && (
                  <span>
                    1시간 <EstimatedFee lot={lot} />
                  </span>
                )}
                {anySpaces && lot.totalSpaces > 0 && <span>{lot.totalSpaces}면</span>}
                {score !== null && (
                  <span>
                    {getDifficultyIcon(score)} {score.toFixed(1)}
                  </span>
                )}
              </div>
            </li>
          )
        })}
      </ul>

      {/* 데스크톱: 테이블 */}
      <div className="hidden md:block">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="text-left text-[11.5px] font-semibold text-muted-foreground">
              <th className="py-2 pr-2 font-semibold">주차장</th>
              <th className="py-2 pr-2 font-semibold">도보(직선)</th>
              {anyPricing && <th className="py-2 pr-2 font-semibold">요금</th>}
              {anyPricing && <th className="py-2 pr-2 font-semibold">1시간</th>}
              {anySpaces && <th className="py-2 pr-2 font-semibold">면수</th>}
              {anyScore && <th className="py-2 font-semibold">난이도</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {visible.map((dl) => {
              const { lot } = dl
              const score = getEvidencedScore(lot.difficulty)
              return (
                <tr key={lot.id}>
                  <td className="py-2.5 pr-2">
                    <Link
                      to="/wiki/$slug"
                      params={{ slug: makeParkingSlug(lot.name, lot.id) }}
                      className="font-semibold text-ink hover:underline"
                    >
                      {lot.name}
                    </Link>
                  </td>
                  <td className="py-2.5 pr-2 tabular-nums text-muted-foreground">
                    {dl.distanceM}m · {dl.walkMinutes}분
                  </td>
                  {anyPricing && (
                    <td className="py-2.5 pr-2">
                      <PricingCell lot={lot} />
                    </td>
                  )}
                  {anyPricing && (
                    <td className="py-2.5 pr-2 tabular-nums">
                      <EstimatedFee lot={lot} />
                    </td>
                  )}
                  {anySpaces && (
                    <td className="py-2.5 pr-2 tabular-nums">
                      {lot.totalSpaces > 0 ? (
                        `${lot.totalSpaces}면`
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </td>
                  )}
                  {anyScore && (
                    <td className="py-2.5 tabular-nums">
                      {score !== null ? (
                        <>
                          {getDifficultyIcon(score)} {score.toFixed(1)}
                        </>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </td>
                  )}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {visible.length < sorted.length && (
        <button
          type="button"
          onClick={() => setExpanded(true)}
          className="mt-3 min-h-11 w-full cursor-pointer rounded-lg bg-zinc-100 px-4 text-[14px] font-semibold text-ink transition-colors hover:text-primary"
        >
          나머지 {sorted.length - visible.length}곳 더 보기
        </button>
      )}

      <p className="mt-3 mb-0 text-[12px] text-muted-foreground">
        거리는 직선거리 기준이며 실제 보행 경로와 다를 수 있습니다.
        {noPricingCount > 0 && ` 요금 정보가 없는 ${noPricingCount}곳은 요금 칸을 비워 두었습니다.`}
        {unconfirmedCount > 0 &&
          ` 「무료 표기」 ${unconfirmedCount}곳은 이용객 전용이거나 요금이 빠졌을 수 있어 무료 수에 넣지 않았습니다.`}
      </p>
    </SectionShell>
  )
}
