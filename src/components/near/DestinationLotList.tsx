import { useHydrated, useLocation, useNavigate, useRouter } from '@tanstack/react-router'
import { X } from 'lucide-react'
import { type ReactNode, useEffect, useMemo, useState } from 'react'
import { DestinationLotRow } from '@/components/near/DestinationLotRow'
import { DestinationMap } from '@/components/near/DestinationMap'
import { isConfirmedFree, isUnconfirmedFree, usageRestriction } from '@/lib/free-parking'
import { getEvidencedScore } from '@/lib/geo-utils'
import { hourlyFee, isStreetParking } from '@/lib/near/hourly-fee'
import type { Destination, DestinationLot } from '@/types/parking'

declare module '@tanstack/react-router' {
  interface HistoryState {
    /** 역 페이지 지도에서 고른 주차장. 뒤로가기로 요약만 닫으려고 방문 기록에 둔다 */
    nearLotId?: string
  }
}

type SortKey = 'near' | 'cheap' | 'easy'

const SORTS: { key: SortKey; label: string }[] = [
  { key: 'near', label: '가까운 순' },
  { key: 'cheap', label: '싼 순' },
  { key: 'easy', label: '쉬운 순' },
]

interface View {
  sort: SortKey
  offStreetOnly: boolean
  freeOnly: boolean
  expanded: boolean
}

const DEFAULT_VIEW: View = { sort: 'near', offStreetOnly: false, freeOnly: false, expanded: false }

/** 상세페이지에 다녀와도 정렬과 펼침이 그대로여야 비교를 이어 갈 수 있다. 버튼을 눌러야만 채워져 서버에서는 늘 비어 있다 */
const lastViews = new Map<string, View>()

/** 처음에 펼쳐 두는 수. 도심은 한 역에 200곳이 넘는다 */
export const INITIAL_ROWS = 20

/** 「쉬운 순」 묶음. 후기로 어렵다고 확인된 곳(2.7점 미만)은 아직 모르는 곳보다 뒤에 둔다 */
function easyGroup(score: number | null): number {
  if (score === null) return 1
  return score >= 2.7 ? 0 : 2
}

export function sortLots(lots: DestinationLot[], key: SortKey): DestinationLot[] {
  const byDistance = (a: DestinationLot, b: DestinationLot) => a.distanceM - b.distanceM
  if (key === 'near') return [...lots].sort(byDistance)
  if (key === 'cheap') {
    // 1시간 요금을 모르는 곳과 조건을 모르는 무료 표기는 뒤에 둔다
    const fees = new Map(lots.map(({ lot }) => [lot.id, hourlyFee(lot).fee ?? Infinity]))
    return [...lots].sort((a, b) => {
      const fa = fees.get(a.lot.id) as number
      const fb = fees.get(b.lot.id) as number
      return fa === fb ? byDistance(a, b) : fa - fb
    })
  }
  return [...lots].sort((a, b) => {
    const sa = getEvidencedScore(a.lot.difficulty)
    const sb = getEvidencedScore(b.lot.difficulty)
    return easyGroup(sa) - easyGroup(sb) || (sb ?? 0) - (sa ?? 0) || byDistance(a, b)
  })
}

function Chip({
  pressed,
  onClick,
  children,
}: {
  pressed: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={`min-h-11 cursor-pointer rounded-full px-3.5 text-[14px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
        pressed ? 'bg-ink text-white' : 'bg-zinc-100 text-ink-2 hover:text-ink'
      }`}
    >
      {children}
    </button>
  )
}

/** 지도에서 고른 주차장. 방문 기록에 한 칸을 쌓아 뒤로가기가 페이지 대신 요약을 닫게 한다 */
function useSelectedLot() {
  const navigate = useNavigate()
  const router = useRouter()
  const [pathname] = useState(() => router.state.location.pathname)
  // 다른 화면으로 떠나는 중에는 주소가 먼저 바뀐다. 그때 요약을 치우면 보고 있던 목록이 밀린다
  const historyLotId = useLocation({
    select: (l) => (l.pathname === pathname ? (l.state.nearLotId ?? null) : undefined),
  })
  // 새로고침해도 방문 기록의 값은 남는다. 서버가 그린 화면과 어긋나지 않게 그때만 첫 렌더 뒤에 옮긴다.
  // 상세페이지에서 돌아올 때는 처음부터 그려야 스크롤 위치가 맞는다
  const hydrated = useHydrated()
  const [selectedId, setSelectedId] = useState(hydrated ? (historyLotId ?? null) : null)
  useEffect(() => {
    if (historyLotId !== undefined) setSelectedId(historyLotId)
  }, [historyLotId])

  const select = (id: string) => {
    if (id === historyLotId) return
    // resetScroll: false 를 쓰지 않는다. 주소가 같아 어차피 움직이지 않고, 쓰면 다음 뒤로가기의 스크롤 복원까지 꺼진다
    navigate({
      to: '.',
      search: true,
      hash: true,
      hashScrollIntoView: false,
      state: (prev) => ({ ...prev, nearLotId: id }),
      replace: Boolean(historyLotId),
    })
  }
  return { selectedId, select, close: () => router.history.back() }
}

/**
 * 역 페이지의 비교 영역: 요금 지도, 정렬·거르기, 목록 (docs/exec-plans/mobile-redesign.plan.md 1단계)
 *
 * 지도와 목록은 같은 순서와 조건을 쓴다. 견주는 값은 1시간 요금 하나다.
 */
export function DestinationLotList({
  place,
  lots,
}: {
  place: Pick<Destination, 'id' | 'name' | 'lat' | 'lng'>
  lots: DestinationLot[]
}) {
  const [view, setView] = useState<View>(() => lastViews.get(place.id) ?? DEFAULT_VIEW)
  const { sort, offStreetOnly, freeOnly, expanded } = view
  const updateView = (patch: Partial<View>) => {
    const next = { ...view, ...patch }
    lastViews.set(place.id, next)
    setView(next)
  }
  const { selectedId, select, close } = useSelectedLot()

  const shown = useMemo(
    () =>
      sortLots(
        lots.filter(
          ({ lot }) =>
            (!offStreetOnly || !isStreetParking(lot)) && (!freeOnly || isConfirmedFree(lot)),
        ),
        sort,
      ),
    [lots, sort, offStreetOnly, freeOnly],
  )
  const visible = expanded ? shown : shown.slice(0, INITIAL_ROWS)
  // 거르기로 빠진 곳은 핀과 함께 요약도 감춘다
  const selected = shown.find(({ lot }) => lot.id === selectedId)

  const streetCount = lots.filter(({ lot }) => isStreetParking(lot)).length
  const freeCount = lots.filter(({ lot }) => isConfirmedFree(lot)).length
  const anyScore = lots.some(({ lot }) => getEvidencedScore(lot.difficulty) !== null)
  const unknownCount = lots.filter(
    ({ lot }) => hourlyFee(lot).fee === null && !usageRestriction(lot),
  ).length
  const unconfirmedCount = lots.filter(({ lot }) => isUnconfirmedFree(lot)).length

  return (
    <div className="flex flex-col gap-3">
      <h2 className="sr-only">{place.name} 주변 주차장 비교</h2>
      <DestinationMap place={place} lots={shown} selectedId={selectedId} onSelect={select} />

      {/* 읽어 주는 영역은 미리 있어야 바뀐 내용을 읽는다 */}
      <p role="status" className="sr-only">
        {selected && `${selected.lot.name} 선택됨. ${hourlyFee(selected.lot).text}`}
      </p>
      {selected && (
        <section
          aria-label="지도에서 고른 주차장"
          className="-mt-2 flex items-start gap-1 border-b border-zinc-100"
        >
          <div className="min-w-0 flex-1">
            <DestinationLotRow dl={selected} />
          </div>
          <button
            type="button"
            aria-label="고른 주차장 요약 닫기"
            onClick={close}
            className="-mr-2 mt-1 inline-flex size-11 shrink-0 cursor-pointer items-center justify-center text-muted-foreground hover:text-ink"
          >
            <X className="size-5" />
          </button>
        </section>
      )}

      <div className="flex flex-wrap gap-1.5">
        {SORTS.filter((s) => s.key !== 'easy' || anyScore).map((s) => (
          <Chip key={s.key} pressed={sort === s.key} onClick={() => updateView({ sort: s.key })}>
            {s.label}
          </Chip>
        ))}
        {streetCount > 0 && streetCount < lots.length && (
          <Chip
            pressed={offStreetOnly}
            onClick={() => updateView({ offStreetOnly: !offStreetOnly })}
          >
            노상 제외
          </Chip>
        )}
        {freeCount > 0 && (
          <Chip pressed={freeOnly} onClick={() => updateView({ freeOnly: !freeOnly })}>
            무료 {freeCount}곳
          </Chip>
        )}
      </div>

      {shown.length === 0 ? (
        <p className="m-0 py-6 text-center text-[15px] text-ink-2">
          조건에 맞는 주차장이 없습니다. 위에서 조건을 하나 풀어 보세요.
        </p>
      ) : (
        <ul
          aria-label="주차장 목록, 오른쪽 금액은 1시간 요금"
          className="m-0 -mt-1 flex list-none flex-col divide-y divide-zinc-100 p-0"
        >
          {visible.map((dl) => (
            <li key={dl.lot.id}>
              <DestinationLotRow dl={dl} />
            </li>
          ))}
        </ul>
      )}

      {visible.length < shown.length && (
        <button
          type="button"
          onClick={() => updateView({ expanded: true })}
          className="min-h-12 w-full cursor-pointer rounded-lg bg-zinc-100 px-4 text-[15px] font-semibold text-ink transition-colors hover:text-primary"
        >
          나머지 {shown.length - visible.length}곳 더 보기
        </button>
      )}

      <p className="m-0 text-[13px] leading-[1.6] text-muted-foreground">
        금액은 할인 전 1시간 요금이고, 거리는 직선거리입니다. 요금은 바뀔 수 있으니 현장 안내를
        확인하세요.
        {unknownCount > 0 && ` ${unknownCount}곳은 자료가 모자라 1시간 요금을 계산하지 못했습니다.`}
        {unconfirmedCount > 0 &&
          ` 그중 「무료 표기」 ${unconfirmedCount}곳은 이용객 전용이거나 요금이 빠졌을 수 있습니다.`}
      </p>
    </div>
  )
}
