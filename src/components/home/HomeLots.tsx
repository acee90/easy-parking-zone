import { Link, useHydrated } from '@tanstack/react-router'
import { ChevronRight, LocateFixed, Star } from 'lucide-react'
import { type MouseEvent, useEffect, useRef, useState } from 'react'
import { HomeLotScene } from '@/components/home/HomeLotScene'
import { HOME_DESTINATIONS } from '@/lib/home-destinations'
import { type HomeArea, type HomeLot, shortLotName } from '@/lib/home-lots'
import { makeDestinationSlug } from '@/lib/slug'
import { fetchHomeNearby, type HomeStation } from '@/server/destinations'

const NEARBY = 'nearby'

/** 상세에 다녀와도 보던 지역을 되살린다. 위치 좌표는 남기지 않는다 */
const last: { area: string; nearby: HomeArea | null } = {
  area: HOME_DESTINATIONS[0].id,
  nearby: null,
}

function facts(lot: HomeLot) {
  return [
    `도보 ${lot.walkMinutes}분`,
    `${lot.distanceM}m`,
    lot.scene === 'street' ? '길가 주차' : null,
    lot.spaces > 0 ? `${lot.spaces.toLocaleString('ko-KR')}면` : null,
  ]
    .filter(Boolean)
    .join(' · ')
}

function LeadLot({ lot, cheapest, moving }: { lot: HomeLot; cheapest: boolean; moving: boolean }) {
  const long = lot.feeText.length > 7
  return (
    <Link
      to="/wiki/$slug"
      params={{ slug: lot.slug }}
      className="relative block min-h-[164px] overflow-hidden bg-primary px-5 py-3.5 text-white focus-visible:outline-3 focus-visible:-outline-offset-4 focus-visible:outline-white"
    >
      <HomeLotScene scene={lot.scene} moving={moving} />
      <span className="relative flex flex-col pr-[124px] max-[350px]:pr-[84px]">
        <span
          className={`font-extrabold leading-[1.1] tracking-[-0.04em] tabular-nums ${long ? 'text-[28px]' : 'text-[42px]'}`}
        >
          {lot.feeText}
        </span>
        <span className="mt-1 text-[14px] font-semibold leading-[1.4]">
          {lot.isHourFee ? '1시간 · ' : ''}
          {cheapest ? '걸어서 5분 안 최저' : '가까운 주차장'}
        </span>
        <span className="mt-2 line-clamp-2 text-[18px] font-extrabold leading-[1.3] tracking-[-0.02em]">
          {lot.name}
        </span>
        <span className="mt-0.5 text-[14px] font-medium leading-[1.5] tabular-nums">
          {facts(lot)}
        </span>
      </span>
    </Link>
  )
}

function LotRow({ lot, max }: { lot: HomeLot; max: number }) {
  return (
    <li>
      <Link
        to="/wiki/$slug"
        params={{ slug: lot.slug }}
        aria-label={`${lot.name}, ${lot.isHourFee ? '1시간 ' : ''}${lot.feeText}, ${facts(lot)}`}
        className="group flex min-h-[60px] items-center gap-2 py-2"
      >
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate max-[350px]:whitespace-normal text-[17px] font-bold leading-[1.4] tracking-[-0.015em] text-ink group-hover:text-primary">
            {shortLotName(lot.name)}
          </span>
          <span className="truncate text-[14px] leading-[1.45] tabular-nums text-ink-2">
            {lot.tag && <b className="font-bold text-ink">{lot.tag} · </b>}
            {facts(lot)}
          </span>
          {lot.quote && (
            <span className="flex min-w-0 items-center gap-1 text-[14px] leading-[1.45] text-ink-2">
              <Star
                aria-hidden="true"
                className="size-3.5 shrink-0 fill-yellow-400 text-yellow-400"
              />
              <b className="tabular-nums text-ink">{lot.quote.score}</b>
              <span className="truncate">{lot.quote.comment}</span>
            </span>
          )}
        </span>
        <span className="flex shrink-0 flex-col items-end">
          <span
            className={`tabular-nums ${lot.isHourFee ? 'text-[20px] font-extrabold tracking-[-0.03em]' : 'text-[15px] font-bold'} leading-[1.3] ${lot.feeText === '무료' ? 'text-good' : 'text-ink'}`}
          >
            {lot.isHourFee && (
              <span className="text-[13px] font-medium tracking-normal text-muted-foreground">
                1시간{' '}
              </span>
            )}
            {lot.feeText}
          </span>
          {lot.hourly !== null && lot.hourly > 0 && (
            <span
              aria-hidden="true"
              className="mt-1 h-1.5 rounded-[2px] bg-zinc-300"
              style={{ width: `${Math.max(4, (lot.hourly / max) * 76).toFixed(0)}px` }}
            />
          )}
        </span>
        <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-primary" />
      </Link>
    </li>
  )
}

function Lots({ area, moving }: { area: HomeArea; moving: boolean }) {
  if (!area.lead) return null
  const max = Math.max(1, ...area.rows.map((lot) => lot.hourly ?? 0))
  return (
    <>
      <LeadLot lot={area.lead} cheapest={area.leadIsCheapest} moving={moving} />
      {area.rows.length > 0 && (
        <div className="px-5 pt-2">
          <p className="m-0 text-[14px] leading-[1.5] text-muted-foreground">
            요금을 견줄 수 있는 곳부터
          </p>
          <ul className="m-0 list-none divide-y divide-zinc-100 p-0">
            {area.rows.map((lot) => (
              <LotRow key={lot.id} lot={lot} max={max} />
            ))}
          </ul>
        </div>
      )}
    </>
  )
}

const tab =
  'inline-flex h-12 shrink-0 cursor-pointer items-center gap-1.5 rounded-t-[10px] px-3.5 text-[16px] whitespace-nowrap focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-ink'
const tabOn = `${tab} bg-primary font-bold text-white`
const tabOff = `${tab} font-semibold text-ink-2 hover:text-primary`

/** 홈 첫 화면. 지역을 고르면 옮겨 가지 않고 그 자리에서 실제 주차장이 바뀐다 */
export function HomeLots({ stations }: { stations: Record<string, HomeStation> }) {
  const hydrated = useHydrated()
  const [selected, setSelected] = useState(() => (hydrated ? last.area : HOME_DESTINATIONS[0].id))
  const [nearby, setNearby] = useState<HomeArea | null>(() => (hydrated ? last.nearby : null))
  const [locating, setLocating] = useState<'idle' | 'busy' | 'denied' | 'failed'>('idle')
  const [moving, setMoving] = useState(false)
  const strip = useRef<HTMLElement>(null)
  const nearbyButton = useRef<HTMLButtonElement>(null)
  /** 늦게 온 위치 결과가 그 사이 고른 역을 덮지 않게 한다 */
  const request = useRef(0)

  // 되살린 지역이 화면 밖에 있으면 띠를 옮긴다
  // biome-ignore lint/correctness/useExhaustiveDependencies: 고른 지역이 바뀔 때만 옮긴다
  useEffect(() => {
    const box = strip.current
    const current = box?.querySelector<HTMLElement>('[data-on]')
    if (box && current)
      box.scrollTo({ left: current.offsetLeft - (box.clientWidth - current.offsetWidth) / 2 })
  }, [selected])

  const select = (area: string) => {
    request.current += 1
    // 위치는 찾은 뒤에 기억한다. 그 전에 떠났다 오면 마지막에 본 역을 보여 준다
    if (area !== NEARBY) last.area = area
    setMoving(true)
    setSelected(area)
  }

  const locate = () => {
    select(NEARBY)
    const id = request.current
    const settle = (state: 'idle' | 'denied' | 'failed', area: HomeArea | null = null) => {
      if (request.current !== id) return
      if (area) {
        last.area = NEARBY
        last.nearby = area
        setNearby(area)
      }
      setLocating(state)
    }
    setLocating('busy')
    if (!navigator.geolocation) {
      settle('failed')
      return
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) =>
        fetchHomeNearby({ data: { lat: coords.latitude, lng: coords.longitude } }).then(
          (area) => settle('idle', area),
          () => settle('failed'),
        ),
      (error) => settle(error.code === error.PERMISSION_DENIED ? 'denied' : 'failed'),
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 60_000 },
    )
  }

  const isNearby = selected === NEARBY
  const destination = HOME_DESTINATIONS.find((d) => d.id === selected)
  const area = isNearby ? (locating === 'idle' ? nearby : null) : stations[selected]
  let message = ''
  if (isNearby && !area?.lead)
    message = {
      busy: '내 위치를 찾고 있습니다…',
      denied: '위치 권한이 꺼져 있습니다. 브라우저 설정에서 켜거나 위에서 역을 골라 주세요.',
      failed: '위치를 확인하지 못했습니다. 다시 시도하거나 위에서 역을 골라 주세요.',
      idle: '1km 안에 등록된 주차장이 없습니다. 위에서 장소를 검색해 보세요.',
    }[locating]

  return (
    <section aria-label="지역별 주차장 바로 보기" className="-mx-5 -mb-5 flex flex-col">
      <nav
        ref={strip}
        aria-label="지역 고르기"
        className="relative flex overflow-x-auto px-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        <button
          ref={nearbyButton}
          type="button"
          onClick={locate}
          aria-pressed={isNearby}
          data-on={isNearby || undefined}
          className={isNearby ? tabOn : tabOff}
        >
          <LocateFixed aria-hidden="true" className="size-[18px]" />내 주변
        </button>
        {HOME_DESTINATIONS.map(({ id, name }) => (
          <Link
            key={id}
            to="/near/$slug"
            params={{ slug: makeDestinationSlug(name, id) }}
            preload={false}
            aria-current={selected === id ? 'true' : undefined}
            data-on={selected === id || undefined}
            // 새 탭으로 열기와 불러오지 못한 역은 원래대로 역 페이지로 간다
            onClick={(e: MouseEvent) => {
              if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || !stations[id]) return
              e.preventDefault()
              select(id)
            }}
            className={selected === id ? tabOn : tabOff}
          >
            {name}
          </Link>
        ))}
      </nav>
      <p role="status" className="sr-only">
        {moving && area?.lead
          ? `${isNearby ? '내 주변' : destination?.name} 주차장 ${area.rows.length + 1}곳을 보여 줍니다.`
          : ''}
      </p>
      {area?.lead ? (
        <Lots key={isNearby ? NEARBY : selected} area={area} moving={moving} />
      ) : (
        isNearby && (
          <div className="flex min-h-[164px] flex-col items-start justify-center gap-3 bg-primary px-5 py-4 text-white">
            <p role="status" className="m-0 text-[17px] font-semibold leading-[1.5]">
              {message}
            </p>
            {(locating === 'failed' || locating === 'denied') && (
              <button
                type="button"
                onClick={() => {
                  // 이 버튼은 찾는 동안 사라진다
                  nearbyButton.current?.focus({ preventScroll: true })
                  locate()
                }}
                className="min-h-11 cursor-pointer rounded-[10px] bg-white px-4 text-[16px] font-bold text-primary"
              >
                다시 시도
              </button>
            )}
          </div>
        )
      )}
      <div className="mx-5 flex items-center justify-between gap-3 border-t border-zinc-100 text-[16px] font-bold">
        {destination ? (
          <Link
            to="/near/$slug"
            params={{ slug: makeDestinationSlug(destination.name, destination.id) }}
            className="inline-flex min-h-12 items-center gap-0.5 text-primary"
          >
            {destination.name}
            {stations[selected] ? ` ${stations[selected].lotCount}곳` : ' 주차장'} 모두 비교
            <ChevronRight aria-hidden="true" className="size-5" />
          </Link>
        ) : (
          <span />
        )}
        <Link
          to="/near"
          className="inline-flex min-h-12 items-center text-ink-2 hover:text-primary"
        >
          다른 역
        </Link>
      </div>
    </section>
  )
}
