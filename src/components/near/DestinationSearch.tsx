import { Link, useHydrated, useNavigate, useRouter } from '@tanstack/react-router'
import { ChevronRight, Search } from 'lucide-react'
import { type ReactNode, useEffect, useId, useRef, useState } from 'react'
import { coreQueryString, LOT_SEARCH_LIMIT, normalizeSearchQuery } from '@/lib/search-query'
import { makeParkingSlug } from '@/lib/slug'
import { searchDestinations } from '@/server/destinations'
import { searchParkingLots } from '@/server/parking'
import type { DestinationSummary, ParkingLot } from '@/types/parking'

interface Found {
  destinations: DestinationSummary[]
  /** 아직 찾지 않았으면 null. 전체 주차장을 훑는 검색이라 이용자가 직접 요청할 때만 부른다 */
  lots: ParkingLot[] | null
}

/** 한 번 찾은 검색어. 고쳐 쓰거나 뒤로 왔을 때 서버에 다시 묻지 않는다 */
const cache = new Map<string, Found>()

/** 방문 기록 한 칸(__TSR_key)마다 친 검색어. 상세에 다녀와도 되살린다 */
const queryByVisit = new Map<string, string>()

/** Enter 로 바로 열 역. 하나뿐이거나 이름이 정확히 같을 때만 고른다 */
function certainDestination(query: string, destinations: DestinationSummary[]) {
  const plain = (v: string) => v.replace(/\s+/g, '')
  const core = plain(coreQueryString(query))
  const exact = destinations.filter((d) => [core, `${core}역`].includes(plain(d.name)))
  if (exact.length === 1) return exact[0]
  return destinations.length === 1 ? destinations[0] : null
}

/** 이름·주소에 검색어가 없는 주차장은 주변 장소로 찾은 것이다 */
function lotNote(query: string, lot: ParkingLot) {
  const words = normalizeSearchQuery(query).core
  const text = `${lot.name} ${lot.address}`.toLowerCase()
  return words.every((w) => text.includes(w.toLowerCase()))
    ? lot.address
    : `${words.join(' ')} 근처 · ${lot.address}`
}

function ResultLink({
  children,
  note,
  ...link
}: { children: ReactNode; note: string } & (
  | { to: '/near/$slug'; params: { slug: string } }
  | { to: '/wiki/$slug'; params: { slug: string } }
)) {
  return (
    <Link {...link} className="group flex min-h-14 items-center gap-3 py-2.5">
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-[17px] font-bold leading-[1.4] text-ink group-hover:text-primary">
          {children}
        </span>
        <span className="text-[14px] leading-[1.5] tabular-nums text-muted-foreground">{note}</span>
      </span>
      <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-primary" />
    </Link>
  )
}

/** 역·장소 검색창. 결과는 창을 띄우지 않고 바로 아래에 펼치고, 검색하는 동안 children 을 감춘다 */
export function DestinationSearch({ children }: { children?: ReactNode }) {
  const inputId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const navigate = useNavigate()
  const { history } = useRouter()
  const visit = () => history.location.state.__TSR_key ?? ''
  const hydrated = useHydrated()
  const [query, setQuery] = useState(() => (hydrated && queryByVisit.get(visit())) || '')
  const [found, setFound] = useState<Record<string, Found>>(() => Object.fromEntries(cache))
  const [failed, setFailed] = useState<string | null>(null)
  const [lotsLoading, setLotsLoading] = useState(false)
  const statusRef = useRef<HTMLParagraphElement>(null)
  /** 결과가 오기 전에 Enter 를 누른 검색어. 그 사이 다른 화면으로 떠났으면 따르지 않는다 */
  const submitted = useRef<{ query: string; visit: string } | null>(null)
  /** 지금 전체 주차장에서 찾고 있는 검색어. Enter 를 거듭 눌러도 한 번만 찾는다 */
  const scanning = useRef<string | null>(null)
  const trimmed = query.trim()
  const latest = useRef(trimmed)
  latest.current = trimmed

  // 화면이 준비되기 전에 입력한 글자와 ?q= 로 제출된 검색어를 이어받는다
  // biome-ignore lint/correctness/useExhaustiveDependencies: 처음 한 번만 이어받는다
  useEffect(() => {
    const early = inputRef.current?.value || new URLSearchParams(window.location.search).get('q')
    if (early && !query) change(early.slice(0, 100))
  }, [])

  const change = (value: string) => {
    setQuery(value)
    queryByVisit.set(visit(), value)
  }

  const keep = (q: string, value: Found) => {
    cache.set(q, value)
    setFound((prev) => ({ ...prev, [q]: value }))
  }

  const open = (d: DestinationSummary) => navigate({ to: '/near/$slug', params: { slug: d.slug } })

  const findLots = async (q: string, destinations: DestinationSummary[]) => {
    if (scanning.current === q) return
    scanning.current = q
    setLotsLoading(true)
    setFailed(null)
    const lots = await searchParkingLots({ data: { query: q } }).catch(() => null)
    if (scanning.current === q) scanning.current = null
    if (lots) keep(q, { destinations, lots })
    if (latest.current !== q) return
    setLotsLoading(false)
    if (!lots) setFailed(q)
  }

  const findDestinations = async (q: string) => {
    setFailed(null)
    const destinations = await searchDestinations({ data: { query: q } }).catch(() => null)
    if (destinations && !cache.has(q)) keep(q, { destinations, lots: null })
    if (latest.current !== q) return
    if (!destinations) setFailed(q)
    else if (submitted.current?.query === q && submitted.current.visit === visit())
      act(q, destinations, null)
  }

  /** Enter: 갈 역이 분명하면 열고, 역이 없으면 주차장에서 찾는다 */
  const act = (q: string, destinations: DestinationSummary[], lots: ParkingLot[] | null) => {
    submitted.current = null
    const target = certainDestination(q, destinations)
    if (target) {
      open(target)
      return
    }
    if (destinations.length === 0 && lots === null) void findLots(q, destinations)
    // 휴대폰에서는 키보드를 내려 결과를 보여 준다
    if (window.matchMedia('(pointer: coarse)').matches) inputRef.current?.blur()
  }

  // biome-ignore lint/correctness/useExhaustiveDependencies: 검색어가 바뀔 때만 다시 찾는다
  useEffect(() => {
    setLotsLoading(scanning.current === trimmed)
    setFailed(null)
    submitted.current = null
    const timer = setTimeout(() => {
      if (trimmed.length >= 2 && !cache.has(trimmed)) void findDestinations(trimmed)
    }, 300)
    return () => clearTimeout(timer)
  }, [trimmed])

  const result = trimmed.length >= 2 ? (found[trimmed] ?? null) : null
  const destinations = result?.destinations ?? []
  const lots = result?.lots ?? []
  const hasFailed = trimmed !== '' && failed === trimmed
  let status = ''
  if (trimmed.length === 1) status = '두 글자 이상 입력하세요.'
  else if (hasFailed) status = '검색하지 못했습니다. 연결을 확인하고 다시 찾아 주세요.'
  else if (lotsLoading) status = '주차장에서 찾는 중…'
  else if (trimmed && !result) status = '찾는 중…'
  else if (result && destinations.length + lots.length === 0)
    status =
      result.lots === null
        ? `‘${trimmed}’에 맞는 역이 없습니다.`
        : `‘${trimmed}’ 결과가 없습니다. 가까운 지하철역 이름으로 찾아보세요.`
  else if (result)
    status = [
      destinations.length > 0 ? `역 ${destinations.length}곳` : null,
      lots.length >= LOT_SEARCH_LIMIT
        ? `주차장은 ${lots.length}곳까지만 보여 줍니다. 동네 이름을 함께 넣어 보세요.`
        : lots.length > 0
          ? `주차장 ${lots.length}곳`
          : null,
    ]
      .filter(Boolean)
      .join(' · ')

  return (
    <div className="flex flex-col gap-3">
      <search>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (trimmed.length < 2) return
            if (result) act(trimmed, destinations, result.lots)
            else {
              submitted.current = { query: trimmed, visit: visit() }
              if (hasFailed) void findDestinations(trimmed)
            }
          }}
        >
          <label htmlFor={inputId} className="sr-only">
            역 또는 주차장 이름
          </label>
          <div className="relative">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-primary"
            />
            <input
              ref={inputRef}
              id={inputId}
              name="q"
              type="search"
              value={query}
              maxLength={100}
              onChange={(e) => change(e.target.value)}
              // 휴대폰에서는 키보드가 아래 절반을 가린다. 결과가 보이게 검색창을 위로 올린다
              onFocus={() => {
                if (window.matchMedia('(max-width: 767px)').matches)
                  inputRef.current?.scrollIntoView({ block: 'start', behavior: 'instant' })
              }}
              placeholder="역이나 주차장 이름"
              autoComplete="off"
              enterKeyHint="search"
              aria-describedby={`${inputId}-status`}
              className="h-14 w-full scroll-mt-3 rounded-[10px] bg-zinc-100 pr-4 pl-12 text-[17px] font-semibold text-ink placeholder:font-normal placeholder:text-zinc-600"
            />
          </div>
        </form>
      </search>
      <p
        ref={statusRef}
        id={`${inputId}-status`}
        role="status"
        tabIndex={-1}
        className="m-0 text-[14px] text-ink-2 empty:-mt-3"
      >
        {status}
      </p>
      {destinations.length > 0 && (
        <ul className="m-0 list-none divide-y divide-zinc-100 border-y border-zinc-100 p-0">
          {destinations.map((d) => (
            <li key={d.id}>
              <ResultLink
                to="/near/$slug"
                params={{ slug: d.slug }}
                note={[d.region, `주변 주차장 ${d.lotCount}곳 비교`].filter(Boolean).join(' · ')}
              >
                {d.name}
              </ResultLink>
            </li>
          ))}
        </ul>
      )}
      {hasFailed && (
        <button
          type="button"
          onClick={() => {
            statusRef.current?.focus({ preventScroll: true })
            void (result ? findLots(trimmed, destinations) : findDestinations(trimmed))
          }}
          className="min-h-12 cursor-pointer rounded-[10px] bg-zinc-100 px-4 text-[17px] font-bold text-ink hover:text-primary"
        >
          다시 찾기
        </button>
      )}
      {result && result.lots === null && !lotsLoading && !hasFailed && (
        <button
          type="button"
          onClick={() => {
            // 이 버튼은 곧 사라진다. 읽던 자리를 바로 위 결과 안내로 옮긴다
            statusRef.current?.focus({ preventScroll: true })
            void findLots(trimmed, destinations)
          }}
          className="min-h-12 cursor-pointer rounded-[10px] bg-zinc-100 px-4 text-[17px] font-bold text-ink hover:text-primary"
        >
          주차장 이름·주소·주변 장소에서 찾기
        </button>
      )}
      {lots.length > 0 && (
        <ul className="m-0 list-none divide-y divide-zinc-100 border-y border-zinc-100 p-0">
          {lots.map((lot) => (
            <li key={lot.id}>
              <ResultLink
                to="/wiki/$slug"
                params={{ slug: makeParkingSlug(lot.name, lot.id) }}
                note={lotNote(trimmed, lot)}
              >
                {lot.name}
              </ResultLink>
            </li>
          ))}
        </ul>
      )}
      {!trimmed && children}
    </div>
  )
}
