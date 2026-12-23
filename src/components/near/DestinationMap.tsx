import { Maximize2, Minimize2, RefreshCw } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Container as MapDiv,
  Marker,
  NaverMap,
  NavermapsProvider,
  useNavermaps,
} from 'react-naver-maps'
import { MapErrorBoundary } from '@/components/MapErrorBoundary'
import { loadNaverMapSdk } from '@/lib/naver-map-sdk'
import { hourlyFee } from '@/lib/near/hourly-fee'
import {
  PIN_HEIGHT,
  PIN_TAIL,
  type PinInput,
  pickFitView,
  pickInitialZoom,
  pickLabeledPins,
} from '@/lib/near/pin-layout'
import type { DestinationLot } from '@/types/parking'

const CLIENT_ID = import.meta.env.VITE_NAVER_MAP_CLIENT_ID ?? ''
const INK = '#18181b'
const PRIMARY = '#155dfc'
/** 점은 작게 그리되 손가락으로 누를 자리는 넉넉히 둔다 */
const DOT_HIT = 28
const COLLAPSED_HEIGHT = 200
const FIT_HEIGHT = 260
/** 오른쪽 위 확대 단추 크기와 여백 */
const BUTTON_SIZE = 44
const BUTTON_INSET = 8

interface Place {
  id: string
  name: string
  lat: number
  lng: number
}

interface DestinationMapProps {
  place: Place
  /** 목록과 같은 순서. 앞에 있을수록 요금이 먼저 보인다 */
  lots: DestinationLot[]
  selectedId: string | null
  onSelect: (id: string) => void
  /** 몇 곳만 견줄 때, 접힌 지도에 모든 핀이 들어오게 맞춘다 */
  fit?: boolean
}

interface MapView {
  expanded: boolean
  zoom?: number
  center?: { lat: number; lng: number }
}

/** 크게 펼친 지도에서 상세페이지에 다녀와도 보던 자리를 지킨다 */
const lastMapViews = new Map<string, MapView>()

function escapeHtml(s: string): string {
  return s.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string,
  )
}

function pillHtml(label: string, background: string, color: string, border: string): string {
  return `<div aria-hidden="true" style="position:absolute;transform:translate(-50%,-100%);cursor:pointer;filter:drop-shadow(0 1px 2px rgba(0,0,0,.28))"><div style="position:absolute;inset:-8px -2px -5px"></div><div style="box-sizing:border-box;height:${PIN_HEIGHT}px;padding:0 8px;display:flex;align-items:center;white-space:nowrap;border-radius:13px;background:${background};color:${color};border:1px solid ${border};font-size:12px;font-weight:700;font-variant-numeric:tabular-nums">${escapeHtml(label)}</div><div style="width:0;height:0;margin:0 auto;border:${PIN_TAIL}px solid transparent;border-bottom:0;border-top-color:${background}"></div></div>`
}

function dotHtml(): string {
  return `<div aria-hidden="true" style="position:absolute;transform:translate(-50%,-50%);width:${DOT_HIT}px;height:${DOT_HIT}px;display:flex;align-items:center;justify-content:center;cursor:pointer"><div style="box-sizing:border-box;width:10px;height:10px;border-radius:50%;background:#71717a;border:1.5px solid #fff;box-shadow:0 1px 2px rgba(0,0,0,.3)"></div></div>`
}

function Pins({
  place,
  lots,
  selectedId,
  onSelect,
  expanded,
  width,
  fit,
}: DestinationMapProps & { expanded: boolean; width: number }) {
  const navermaps = useNavermaps()
  const mapRef = useRef<naver.maps.Map | null>(null)
  const height = fit ? FIT_HEIGHT : COLLAPSED_HEIGHT
  const [initial] = useState(() => {
    const points = lots.map(({ lot }) => lot)
    if (fit) return pickFitView([place, ...points], { width, height })
    return {
      zoom: pickInitialZoom(place, points, { width, height }),
      center: { lat: place.lat, lng: place.lng },
    }
  })
  const [saved] = useState(() => {
    const view = lastMapViews.get(place.id)
    return view?.expanded ? view : undefined
  })
  const [zoom, setZoom] = useState(saved?.zoom ?? initial.zoom)
  const pins = useMemo<PinInput[]>(
    () =>
      lots.map(({ lot }) => {
        const { fee, text } = hourlyFee(lot)
        return { id: lot.id, lat: lot.lat, lng: lot.lng, label: fee === null ? null : text }
      }),
    [lots],
  )
  const labeled = useMemo(
    () =>
      pickLabeledPins(
        pins,
        zoom,
        [{ ...place, label: place.name }],
        // 접힌 지도는 끌 수 없어 단추 밑에 요금을 두면 볼 방법이 없다
        expanded
          ? undefined
          : {
              left: width / 2 - BUTTON_SIZE - BUTTON_INSET,
              right: width / 2,
              top: -height / 2,
              bottom: -height / 2 + BUTTON_SIZE + BUTTON_INSET,
            },
        initial.center,
      ),
    [pins, zoom, place, expanded, width, height, initial],
  )
  const center = useMemo(
    () => new navermaps.LatLng(initial.center.lat, initial.center.lng),
    [navermaps, initial],
  )

  // 높이를 바꾸면 지도에 새 크기를 알리고 처음 위치로 돌아간다
  const sizedFor = useRef(expanded)
  useEffect(() => {
    const map = mapRef.current
    if (!map || sizedFor.current === expanded) return
    sizedFor.current = expanded
    map.autoResize()
    map.setZoom(initial.zoom)
    map.setCenter(center)
  }, [expanded, center, initial])

  return (
    <NaverMap
      ref={mapRef}
      defaultCenter={
        saved?.center ? new navermaps.LatLng(saved.center.lat, saved.center.lng) : center
      }
      defaultZoom={saved?.zoom ?? initial.zoom}
      minZoom={13}
      maxZoom={19}
      // 접힌 지도는 페이지를 밀어 올리는 손가락을 가로채지 않는다
      draggable={expanded}
      pinchZoom={expanded}
      scrollWheel={expanded}
      disableDoubleTapZoom={!expanded}
      disableDoubleClickZoom={!expanded}
      disableTwoFingerTapZoom={!expanded}
      keyboardShortcuts={false}
      scaleControl={false}
      mapDataControl={false}
      onZoomChanged={(z: number) => {
        setZoom(Math.round(z))
        lastMapViews.set(place.id, { ...lastMapViews.get(place.id), expanded, zoom: Math.round(z) })
      }}
      onCenterChanged={(c: naver.maps.Coord) =>
        lastMapViews.set(place.id, {
          ...lastMapViews.get(place.id),
          expanded,
          center: { lat: c.y, lng: c.x },
        })
      }
    >
      <Marker
        position={{ lat: place.lat, lng: place.lng }}
        title={place.name}
        clickable={false}
        zIndex={500}
        icon={{ content: pillHtml(place.name, INK, '#fff', INK) }}
      />
      {pins.map((pin) => {
        const selected = pin.id === selectedId
        const labelText = selected ? (pin.label ?? '선택') : labeled.has(pin.id) ? pin.label : null
        const content = labelText
          ? selected
            ? pillHtml(labelText, PRIMARY, '#fff', PRIMARY)
            : pillHtml(labelText, '#fff', INK, '#d4d4d8')
          : dotHtml()
        return (
          <Marker
            key={pin.id}
            position={{ lat: pin.lat, lng: pin.lng }}
            zIndex={selected ? 1000 : labelText ? 100 : 10}
            icon={{ content }}
            onClick={() => onSelect(pin.id)}
          />
        )
      })}
    </NaverMap>
  )
}

/** 목적지 주변 요금 지도. 지도를 못 불러와도 아래 목록만으로 비교할 수 있어야 한다 */
export function DestinationMap(props: DestinationMapProps) {
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [retryKey, setRetryKey] = useState(0)
  const placeId = props.place.id
  const [expanded, setExpanded] = useState(() => lastMapViews.get(placeId)?.expanded ?? false)
  const sectionRef = useRef<HTMLElement>(null)
  const [width, setWidth] = useState(358)
  useEffect(() => {
    if (sectionRef.current) setWidth(sectionRef.current.clientWidth)
  }, [])
  const toggle = () => {
    // 접었다 펴면 목적지로 돌아온다
    lastMapViews.set(placeId, { expanded: !expanded })
    setExpanded(!expanded)
  }

  // biome-ignore lint/correctness/useExhaustiveDependencies: retryKey 는 다시 시도 신호로만 쓴다
  useEffect(() => {
    let cancelled = false
    setState('loading')
    // 키 인증 실패는 SDK 가 이 전역 함수로만 알린다. 받지 않으면 빈 칸이 남는다
    const mapWindow = window as Window & { navermap_authFailure?: () => void }
    mapWindow.navermap_authFailure = () => {
      if (!cancelled) setState('error')
    }
    loadNaverMapSdk(CLIENT_ID)
      .then(() => {
        if (!cancelled) setState('ready')
      })
      .catch((error) => {
        console.error('[Naver Maps SDK] destination map load failed:', error)
        if (!cancelled) setState('error')
      })
    return () => {
      cancelled = true
      delete mapWindow.navermap_authFailure
    }
  }, [retryKey])

  const errorNotice = (
    <div className="flex h-full flex-col items-center justify-center gap-2 text-[14px] text-ink-2">
      지도를 불러오지 못했습니다
      <button
        type="button"
        onClick={() => setRetryKey((k) => k + 1)}
        className="inline-flex h-11 cursor-pointer items-center gap-1.5 rounded-full bg-white px-4 font-semibold text-ink"
      >
        <RefreshCw className="size-4" />
        다시 시도
      </button>
    </div>
  )

  return (
    <section
      ref={sectionRef}
      aria-label={`${props.place.name} 주변 주차장 요금 지도`}
      className={`relative overflow-hidden rounded-[10px] bg-zinc-100 ${expanded ? 'h-[clamp(240px,calc(100svh-300px),520px)]' : props.fit ? 'h-[260px]' : 'h-[200px]'}`}
    >
      {/* SDK 는 인증에 실패하면 스스로를 지워, 지도를 그리거나 걷어 내는 도중에 예외를 낸다.
          목록까지 죽지 않도록 지도를 치울 때도 남아 있는 바깥에서 막는다 */}
      <MapErrorBoundary key={retryKey} fallback={errorNotice}>
        {state === 'loading' && (
          <div className="flex h-full items-center justify-center text-[14px] text-ink-2">
            지도를 불러오는 중입니다
          </div>
        )}
        {state === 'error' && errorNotice}
        {state === 'ready' && (
          <>
            <NavermapsProvider ncpKeyId={CLIENT_ID}>
              <MapDiv style={{ width: '100%', height: '100%' }}>
                <Pins {...props} expanded={expanded} width={width} />
              </MapDiv>
            </NavermapsProvider>
            <button
              type="button"
              aria-expanded={expanded}
              aria-label={expanded ? '지도 접기' : '지도 크게'}
              onClick={toggle}
              className="absolute top-2 right-2 z-10 inline-flex size-11 cursor-pointer items-center justify-center rounded-full bg-white text-ink shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {expanded ? <Minimize2 className="size-5" /> : <Maximize2 className="size-5" />}
            </button>
          </>
        )}
      </MapErrorBoundary>
    </section>
  )
}
