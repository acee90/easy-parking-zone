import { CustomFont, type FontWeight, ImageResponse } from 'cf-workers-og'
import { getEditorialGuide } from '@/lib/editorial-guides'
import { isUnconfirmedFree } from '@/lib/free-parking'
import { isValidCoord, type ProjectedPin, projectPins } from '@/lib/og-image'
import { formatTimeRange } from '@/lib/parking-display'
import { estimateFee, isAllDayFree } from '@/lib/parking-fee'
import { dropUnreliablePricing, hasCopiedValues } from '@/lib/unreliable-lots'
import { estimateVerifiedFee, getVerifiedParkingGuide } from '@/lib/verified-parking-guides'
import { latBandSql } from '@/server/geo-sql'

const SITE_URL = 'https://easy-parking.xyz'
const FALLBACK_OG_URL = `${SITE_URL}/og-image.png`
const OG_WIDTH = 1200
const OG_HEIGHT = 630
const MAP_SIZE = 380
/** 그림 내용이 바뀌면 올린다. 전에 저장한 그림을 다시 쓰지 않게 한다 */
const RENDER_REVISION = 2
const CACHE_CONTROL = 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400'
const BASE_FONT_CHARS =
  '0123456789,.-·:/()~%+원면곳분시간쉬운주차장easy-parking.xyz유료무료공식안내확인정보목적지비교가이드기본운영반경최저가까운상시종일평일미상없음위치기준주변분포'
const SAFARI_TTF_UA =
  'Mozilla/5.0 (Macintosh; U; Intel Mac OS X 10_6_8; de-at) AppleWebKit/533.21.1 (KHTML, like Gecko) Version/5.0.5 Safari/533.21.1'

const GUIDE_ROUTE = /^\/api\/og\/guide\/([a-z0-9-]{2,64})\.png$/
const NEAR_ROUTE = /^\/api\/og\/near\/(D-\d{1,8})\.png$/
const WIKI_ROUTE = /^\/api\/og\/wiki\/((?:KA|NV|MODU|HP)-[\d_]+|\d{3}-\d+-\d+)\.png$/

export type OgTarget =
  | { kind: 'guide'; slug: string }
  | { kind: 'near'; destId: string }
  | { kind: 'wiki'; lotId: string }

interface OgKpi {
  label: string
  value: string
  accent?: 'green' | 'blue'
}

export interface OgCardData {
  badge: string
  badgeTone: 'blue' | 'green' | 'slate'
  title: string
  subtitle: string
  kpis: [OgKpi, OgKpi, OgKpi]
  mapTitle: string
  pins: ProjectedPin[]
  hasMapCenter: boolean
  legendCenterLabel: string
}

export interface OgHandlerOptions {
  loadFonts?: (texts: string[]) => Promise<CustomFont[]>
  cache?: Cache | null
}

interface PricingRow {
  is_free: number | boolean | null
  base_time: number | null
  base_fee: number | null
  extra_time: number | null
  extra_fee: number | null
  daily_max: number | null
  monthly_pass: number | null
}

interface DestinationRow {
  id: string
  name: string
  address: string | null
  lat: number | null
  lng: number | null
  lot_count: number
}

interface DestinationLotPinRow extends PricingRow {
  lat: number | null
  lng: number | null
  distance_m: number | null
  parking_lot_id: string
}

interface ParkingDetailRow extends PricingRow {
  id: string
  name: string
  type: string | null
  address: string | null
  lat: number | null
  lng: number | null
  total_spaces: number | null
  weekday_start: string | null
  weekday_end: string | null
  saturday_start: string | null
  saturday_end: string | null
  holiday_start: string | null
  holiday_end: string | null
  review_count: number | null
}

interface NearbyPinRow extends PricingRow {
  lat: number | null
  lng: number | null
}

export function parseOgPath(pathname: string): OgTarget | null {
  const guideMatch = pathname.match(GUIDE_ROUTE)
  if (guideMatch) return { kind: 'guide', slug: guideMatch[1] }
  const nearMatch = pathname.match(NEAR_ROUTE)
  if (nearMatch) return { kind: 'near', destId: nearMatch[1] }
  const wikiMatch = pathname.match(WIKI_ROUTE)
  if (wikiMatch) return { kind: 'wiki', lotId: wikiMatch[1] }
  return null
}

function toPricing(row: PricingRow) {
  return {
    isFree: Boolean(row.is_free),
    baseTime: Number(row.base_time ?? 0),
    baseFee: Number(row.base_fee ?? 0),
    extraTime: Number(row.extra_time ?? 0),
    extraFee: Number(row.extra_fee ?? 0),
    dailyMax:
      row.daily_max != null && Number(row.daily_max) > 0 ? Number(row.daily_max) : undefined,
    monthlyPass:
      row.monthly_pass != null && Number(row.monthly_pass) > 0
        ? Number(row.monthly_pass)
        : undefined,
  }
}

function estimateRow1h(id: string, row: PricingRow): number | null {
  const guide = getVerifiedParkingGuide(id)
  if (guide) return estimateVerifiedFee(guide, 60)
  return estimateFee(dropUnreliablePricing(id, toPricing(row)), 60)
}

function truncateText(value: string, maxChars: number): string {
  const trimmed = value.replace(/\s+/g, ' ').trim()
  if (trimmed.length <= maxChars) return trimmed
  return `${trimmed.slice(0, maxChars - 1).trim()}…`
}

function splitTitleTokens(title: string): Array<{ key: string; text: string }> {
  const counts = new Map<string, number>()
  return title
    .split(/\s+/)
    .filter(Boolean)
    .map((text) => {
      const next = (counts.get(text) ?? 0) + 1
      counts.set(text, next)
      return { key: `${text}-${next}`, text }
    })
}

function shortAddress(address: string | null | undefined, fallback: string): string {
  if (!address) return fallback
  const parts = address.trim().split(/\s+/).slice(0, 3)
  return parts.join(' ') || fallback
}

export async function loadKoreanSubsetFonts(texts: string[]): Promise<CustomFont[]> {
  const uniqueChars = [...new Set(`${BASE_FONT_CHARS}${texts.join('')}`)].join('')
  const cssUrl = `https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@500;700&text=${encodeURIComponent(uniqueChars)}`
  const cssRes = await fetch(cssUrl, { headers: { 'User-Agent': SAFARI_TTF_UA } })
  if (!cssRes.ok) throw new Error(`Google Fonts CSS HTTP ${cssRes.status}`)
  const css = await cssRes.text()

  const faces = [...css.matchAll(/@font-face\s*\{([^}]+)\}/g)].map((m) => m[1])
  const entries: Array<{ weight: FontWeight; url: string }> = []
  for (const face of faces) {
    const weightMatch = face.match(/font-weight:\s*(\d{3})/)
    const urlMatch = face.match(/src:\s*url\(([^)]+)\)/)
    if (!urlMatch) continue
    const rawWeight = Number(weightMatch?.[1] ?? 500)
    const weight: FontWeight = rawWeight >= 700 ? 700 : 500
    entries.push({ weight, url: urlMatch[1].replace(/^['"]|['"]$/g, '') })
  }
  if (entries.length === 0) throw new Error('No TTF font URLs found in Google Fonts CSS')

  const loaded = await Promise.all(
    entries.slice(0, 2).map(async ({ weight, url }) => {
      const fontRes = await fetch(url)
      if (!fontRes.ok) throw new Error(`Google Fonts TTF HTTP ${fontRes.status}`)
      const buffer = await fontRes.arrayBuffer()
      return new CustomFont('Noto Sans KR', buffer, { weight, style: 'normal' })
    }),
  )
  return loaded
}

async function loadGuideCardData(slug: string, db: D1Database): Promise<OgCardData | null> {
  const guide = getEditorialGuide(slug)
  if (!guide) return null

  const dest = await db
    .prepare('SELECT id, name, address, lat, lng, lot_count FROM destinations WHERE id = ? LIMIT 1')
    .bind(guide.destinationId)
    .first<DestinationRow>()
  if (!dest) return null

  const lotsRes = await db
    .prepare(
      `SELECT dl.parking_lot_id, dl.distance_m, p.lat, p.lng,
              p.is_free, p.base_time, p.base_fee, p.extra_time, p.extra_fee, p.daily_max, p.monthly_pass
       FROM destination_lots dl
       JOIN parking_lots p ON p.id = dl.parking_lot_id
       WHERE dl.destination_id = ?
       ORDER BY dl.rank ASC`,
    )
    .bind(guide.destinationId)
    .all<DestinationLotPinRow>()
  const lots = lotsRes.results ?? []

  const selectedSet = new Set(guide.comparisonLotIds)
  const paid1h = lots
    .filter((row) => selectedSet.has(row.parking_lot_id))
    .map((row) => estimateRow1h(row.parking_lot_id, row))
    .filter((fee): fee is number => fee !== null && fee > 0)
  const lowest1h = paid1h.length > 0 ? Math.min(...paid1h) : null

  const center = { lat: Number(dest.lat ?? 0), lng: Number(dest.lng ?? 0) }
  const hasMapCenter = isValidCoord(center)
  const pins = hasMapCenter
    ? projectPins(
        center,
        lots.map((l) => ({
          lat: Number(l.lat ?? 0),
          lng: Number(l.lng ?? 0),
          isFree: isAllDayFree(toPricing(l)),
        })),
        { size: MAP_SIZE, radiusM: 1000, maxPins: 24 },
      )
    : []

  return {
    badge: '주차 가이드',
    badgeTone: 'blue',
    title: truncateText(guide.title, 34),
    subtitle: `${guide.region} · ${guide.destinationName} 반경 1km 비교 · ${guide.updatedAt} 갱신`,
    kpis: [
      { label: '반경 1km 주차장', value: `${lots.length || dest.lot_count}곳` },
      { label: '비교 선정', value: `${guide.comparisonLotIds.length}곳` },
      {
        label: '확인 최저 1시간',
        value: lowest1h !== null ? `${lowest1h.toLocaleString('ko-KR')}원` : '정보 확인',
        accent: lowest1h !== null ? 'blue' : undefined,
      },
    ],
    mapTitle: `${guide.destinationName} 반경 1km 분포`,
    pins,
    hasMapCenter,
    legendCenterLabel: guide.destinationName,
  }
}

async function loadNearCardData(destId: string, db: D1Database): Promise<OgCardData | null> {
  const dest = await db
    .prepare('SELECT id, name, address, lat, lng, lot_count FROM destinations WHERE id = ? LIMIT 1')
    .bind(destId)
    .first<DestinationRow>()
  if (!dest) return null

  const lotsRes = await db
    .prepare(
      `SELECT dl.parking_lot_id, dl.distance_m, p.lat, p.lng,
              p.is_free, p.base_time, p.base_fee, p.extra_time, p.extra_fee, p.daily_max, p.monthly_pass
       FROM destination_lots dl
       JOIN parking_lots p ON p.id = dl.parking_lot_id
       WHERE dl.destination_id = ?
       ORDER BY dl.rank ASC`,
    )
    .bind(destId)
    .all<DestinationLotPinRow>()
  const lots = lotsRes.results ?? []
  const freeCount = lots.filter((row) => isAllDayFree(toPricing(row))).length
  const nearestM = lots[0]?.distance_m != null ? Math.round(Number(lots[0].distance_m)) : null

  const center = { lat: Number(dest.lat ?? 0), lng: Number(dest.lng ?? 0) }
  const hasMapCenter = isValidCoord(center)
  const pins = hasMapCenter
    ? projectPins(
        center,
        lots.map((l) => ({
          lat: Number(l.lat ?? 0),
          lng: Number(l.lng ?? 0),
          isFree: isAllDayFree(toPricing(l)),
        })),
        { size: MAP_SIZE, radiusM: 1000, maxPins: 24 },
      )
    : []

  return {
    badge: '목적지 비교',
    badgeTone: 'blue',
    title: truncateText(`${dest.name} 근처 주차장 ${lots.length || dest.lot_count}곳`, 34),
    subtitle: `${shortAddress(dest.address, `${dest.name} 일대`)} · 반경 1km 거리·요금 비교`,
    kpis: [
      { label: '주변 주차장', value: `${lots.length || dest.lot_count}곳` },
      {
        label: '무료 표기',
        value: freeCount > 0 ? `${freeCount}곳` : '없음',
        accent: freeCount > 0 ? 'green' : undefined,
      },
      { label: '가장 가까운 곳', value: nearestM !== null ? `${nearestM}m` : '—' },
    ],
    mapTitle: `${dest.name} 반경 1km 분포`,
    pins,
    hasMapCenter,
    legendCenterLabel: dest.name,
  }
}

async function loadWikiCardData(lotId: string, db: D1Database): Promise<OgCardData | null> {
  const lot = await db
    .prepare(
      `SELECT p.id, p.name, p.type, p.address, p.lat, p.lng, p.total_spaces,
              p.is_free, p.base_time, p.base_fee, p.extra_time, p.extra_fee, p.daily_max, p.monthly_pass,
              p.weekday_start, p.weekday_end, p.saturday_start, p.saturday_end, p.holiday_start, p.holiday_end,
              COALESCE(s.review_count, 0) AS review_count
       FROM parking_lots p
       LEFT JOIN parking_lot_stats s ON s.parking_lot_id = p.id
       WHERE p.id = ? LIMIT 1`,
    )
    .bind(lotId)
    .first<ParkingDetailRow>()
  if (!lot) return null

  const verifiedGuide = getVerifiedParkingGuide(lot.id)
  const effectivePricing = verifiedGuide?.pricing ?? dropUnreliablePricing(lot.id, toPricing(lot))
  const fee1h = verifiedGuide
    ? estimateVerifiedFee(verifiedGuide, 60)
    : estimateFee(effectivePricing, 60)
  const freeAllDay = !verifiedGuide && isAllDayFree(effectivePricing)
  // 조건을 모르는 무료 표기는 공유 이미지에서도 무료라고 단언하지 않는다
  const unconfirmedFree = isUnconfirmedFree({
    id: lot.id,
    type: lot.type ?? '',
    pricing: effectivePricing,
  })
  const isFreeLabel = verifiedGuide ? verifiedGuide.pricing.isFree : freeAllDay

  const center = { lat: Number(lot.lat ?? 0), lng: Number(lot.lng ?? 0) }
  const hasMapCenter = isValidCoord(center)
  let pins: ProjectedPin[] = []
  if (hasMapCenter) {
    const nearbyRes = await db
      .prepare(
        `SELECT lat, lng, is_free, base_time, base_fee, extra_time, extra_fee, daily_max, monthly_pass
         FROM parking_lots
         WHERE id != ?
           AND ${latBandSql('lat', center.lat - 0.009, center.lat + 0.009)}
           AND lat BETWEEN ? AND ?
           AND lng BETWEEN ? AND ?
         LIMIT 60`,
      )
      .bind(lot.id, center.lat - 0.009, center.lat + 0.009, center.lng - 0.011, center.lng + 0.011)
      .all<NearbyPinRow>()
    pins = projectPins(
      center,
      (nearbyRes.results ?? []).map((row) => ({
        lat: Number(row.lat ?? 0),
        lng: Number(row.lng ?? 0),
        isFree: isAllDayFree(toPricing(row)),
      })),
      { size: MAP_SIZE, radiusM: 1000, maxPins: 24 },
    )
  }

  const weekdayHours = formatTimeRange({
    start: lot.weekday_start ?? '',
    end: lot.weekday_end ?? '',
  })
  const spacesText =
    !hasCopiedValues(lot.id) && lot.total_spaces != null && Number(lot.total_spaces) > 0
      ? `${Number(lot.total_spaces).toLocaleString('ko-KR')}면`
      : '정보 없음'
  const feeText = isFreeLabel
    ? unconfirmedFree
      ? '무료 표기'
      : '무료'
    : fee1h !== null
      ? `${fee1h.toLocaleString('ko-KR')}원`
      : '정보 없음'

  return {
    badge: verifiedGuide
      ? '공식 안내 확인'
      : Number(lot.review_count ?? 0) > 0
        ? '후기 보유'
        : '주차장 정보',
    badgeTone: verifiedGuide ? 'green' : 'slate',
    title: truncateText(lot.name, 30),
    subtitle: truncateText(
      [shortAddress(lot.address, ''), lot.type ? `${lot.type} 주차장` : '']
        .filter(Boolean)
        .join(' · '),
      42,
    ),
    kpis: [
      {
        label: isFreeLabel ? '주차 요금' : '1시간 예상',
        value: feeText,
        accent: isFreeLabel && !unconfirmedFree ? 'green' : undefined,
      },
      { label: '주차면', value: spacesText },
      { label: '평일 운영', value: weekdayHours ?? '정보 없음' },
    ],
    mapTitle: '주변 1km 주차장 분포',
    pins,
    hasMapCenter,
    legendCenterLabel: '선택 주차장',
  }
}

export async function loadOgCardData(
  target: OgTarget,
  db: D1Database | undefined,
): Promise<OgCardData | null> {
  if (!db) return null
  if (target.kind === 'guide') return loadGuideCardData(target.slug, db)
  if (target.kind === 'near') return loadNearCardData(target.destId, db)
  return loadWikiCardData(target.lotId, db)
}

function renderCardElement(card: OgCardData) {
  const badgeBg =
    card.badgeTone === 'green' ? '#ECFDF5' : card.badgeTone === 'blue' ? '#EFF6FF' : '#F4F4F5'
  const badgeColor =
    card.badgeTone === 'green' ? '#047857' : card.badgeTone === 'blue' ? '#1D4ED8' : '#3F3F46'
  const half = MAP_SIZE / 2
  const titleFontSize = card.title.length > 22 ? 40 : 46

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        width: `${OG_WIDTH}px`,
        height: `${OG_HEIGHT}px`,
        backgroundColor: '#FFFFFF',
        fontFamily: 'Noto Sans KR',
        color: '#18181B',
      }}
    >
      <div style={{ display: 'flex', width: '100%', height: '6px', backgroundColor: '#2563EB' }} />
      <div
        style={{
          display: 'flex',
          flexDirection: 'row',
          flex: 1,
          padding: '44px 48px',
          justifyContent: 'space-between',
          alignItems: 'stretch',
        }}
      >
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            width: '672px',
            justifyContent: 'space-between',
            paddingRight: '28px',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <div
              style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: '12px' }}
            >
              <div
                style={{
                  display: 'flex',
                  fontSize: '20px',
                  fontWeight: 700,
                  color: '#2563EB',
                }}
              >
                쉬운주차장
              </div>
              <div
                style={{
                  display: 'flex',
                  padding: '5px 12px',
                  borderRadius: '6px',
                  backgroundColor: badgeBg,
                  color: badgeColor,
                  fontSize: '15px',
                  fontWeight: 700,
                }}
              >
                {card.badge}
              </div>
            </div>

            <div
              style={{
                display: 'flex',
                flexDirection: 'row',
                flexWrap: 'wrap',
                marginTop: '30px',
                fontSize: `${titleFontSize}px`,
                fontWeight: 700,
                lineHeight: 1.28,
                letterSpacing: '-0.02em',
                columnGap: '10px',
                rowGap: '4px',
                color: '#18181B',
              }}
            >
              {splitTitleTokens(card.title).map((token) => (
                <div key={token.key} style={{ display: 'flex' }}>
                  {token.text}
                </div>
              ))}
            </div>

            <div
              style={{
                display: 'flex',
                marginTop: '18px',
                fontSize: '22px',
                fontWeight: 500,
                lineHeight: 1.4,
                color: '#52525B',
              }}
            >
              {card.subtitle}
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              borderTop: '1px solid #E4E4E7',
              paddingTop: '24px',
            }}
          >
            <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'stretch' }}>
              {card.kpis.map((kpi, idx) => (
                <div
                  key={kpi.label}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    flex: 1,
                    paddingLeft: idx === 0 ? '0px' : '22px',
                    paddingRight: idx === 2 ? '0px' : '16px',
                    borderLeft: idx === 0 ? 'none' : '1px solid #E4E4E7',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      fontSize: '15px',
                      fontWeight: 500,
                      color: '#71717A',
                    }}
                  >
                    {kpi.label}
                  </div>
                  <div
                    style={{
                      display: 'flex',
                      marginTop: '6px',
                      fontSize: '26px',
                      fontWeight: 700,
                      color:
                        kpi.accent === 'green'
                          ? '#15803D'
                          : kpi.accent === 'blue'
                            ? '#1D4ED8'
                            : '#18181B',
                    }}
                  >
                    {kpi.value}
                  </div>
                </div>
              ))}
            </div>
            <div
              style={{
                display: 'flex',
                marginTop: '20px',
                fontSize: '15px',
                fontWeight: 500,
                color: '#A1A1AA',
              }}
            >
              easy-parking.xyz
            </div>
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            width: '412px',
            borderRadius: '14px',
            backgroundColor: '#F8FAFC',
            padding: '16px',
            justifyContent: 'space-between',
          }}
        >
          <div
            style={{
              display: 'flex',
              fontSize: '14px',
              fontWeight: 700,
              color: '#3F3F46',
              marginBottom: '8px',
            }}
          >
            {card.mapTitle}
          </div>

          <div
            style={{
              display: 'flex',
              width: `${MAP_SIZE}px`,
              height: `${MAP_SIZE}px`,
              borderRadius: '10px',
              overflow: 'hidden',
              backgroundColor: '#F1F5F9',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <svg
              role="img"
              aria-label={card.mapTitle}
              width={MAP_SIZE}
              height={MAP_SIZE}
              viewBox={`0 0 ${MAP_SIZE} ${MAP_SIZE}`}
            >
              <rect x="0" y="0" width={MAP_SIZE} height={MAP_SIZE} fill="#F1F5F9" />
              {[76, 152, 228, 304].map((pos) => (
                <line
                  key={`v-${pos}`}
                  x1={pos}
                  y1="0"
                  x2={pos}
                  y2={MAP_SIZE}
                  stroke="#E2E8F0"
                  strokeWidth="1"
                />
              ))}
              {[76, 152, 228, 304].map((pos) => (
                <line
                  key={`h-${pos}`}
                  x1="0"
                  y1={pos}
                  x2={MAP_SIZE}
                  y2={pos}
                  stroke="#E2E8F0"
                  strokeWidth="1"
                />
              ))}
              <circle
                cx={half}
                cy={half}
                r="166"
                fill="#FFFFFF"
                fillOpacity="0.65"
                stroke="#CBD5E1"
                strokeWidth="1.5"
                strokeDasharray="6 6"
              />
              <circle
                cx={half}
                cy={half}
                r="83"
                fill="none"
                stroke="#CBD5E1"
                strokeWidth="1.5"
                strokeDasharray="5 5"
              />
              {card.pins.map((pin) => (
                <circle
                  key={`${pin.x}-${pin.y}-${pin.distanceM}-${pin.isFree ? 'f' : 'p'}`}
                  cx={pin.x}
                  cy={pin.y}
                  r="6"
                  fill={pin.isFree ? '#16A34A' : '#64748B'}
                  stroke="#FFFFFF"
                  strokeWidth="2"
                />
              ))}
              {card.hasMapCenter && (
                <circle cx={half} cy={half} r="20" fill="#2563EB" fillOpacity="0.18" />
              )}
              {card.hasMapCenter && (
                <circle cx={half} cy={half} r="9" fill="#2563EB" stroke="#FFFFFF" strokeWidth="3" />
              )}
            </svg>
          </div>

          <div
            style={{
              display: 'flex',
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginTop: '10px',
              fontSize: '13px',
              fontWeight: 500,
              color: '#52525B',
            }}
          >
            <div
              style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: '6px' }}
            >
              <div
                style={{
                  display: 'flex',
                  width: '10px',
                  height: '10px',
                  borderRadius: '5px',
                  backgroundColor: '#2563EB',
                }}
              />
              <div style={{ display: 'flex' }}>{truncateText(card.legendCenterLabel, 10)}</div>
            </div>
            <div
              style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: '12px' }}
            >
              <div
                style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: '5px' }}
              >
                <div
                  style={{
                    display: 'flex',
                    width: '8px',
                    height: '8px',
                    borderRadius: '4px',
                    backgroundColor: '#64748B',
                  }}
                />
                <div style={{ display: 'flex' }}>유료</div>
              </div>
              <div
                style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: '5px' }}
              >
                <div
                  style={{
                    display: 'flex',
                    width: '8px',
                    height: '8px',
                    borderRadius: '4px',
                    backgroundColor: '#16A34A',
                  }}
                />
                <div style={{ display: 'flex' }}>무료</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

function getEdgeCache(override?: Cache | null): Cache | null {
  if (override !== undefined) return override
  if (typeof caches === 'undefined') return null
  return (caches as unknown as { default?: Cache }).default ?? null
}

export async function handleOgImage(
  pathname: string,
  method: string,
  db?: D1Database,
  ctx?: ExecutionContext,
  options: OgHandlerOptions = {},
): Promise<Response> {
  if (method !== 'GET' && method !== 'HEAD') {
    return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } })
  }

  const target = parseOgPath(pathname)
  if (!target) return new Response(null, { status: 404 })

  const cache = getEdgeCache(options.cache)
  const cacheKey = new Request(`${SITE_URL}${pathname}?r=${RENDER_REVISION}`, { method: 'GET' })

  if (method === 'GET' && cache) {
    const cached = await cache.match(cacheKey)
    if (cached) return cached
  }

  const card = await loadOgCardData(target, db)
  if (!card) return new Response(null, { status: 404 })

  if (method === 'HEAD') {
    return new Response(null, {
      status: 200,
      headers: {
        'Content-Type': 'image/png',
        'Cache-Control': CACHE_CONTROL,
      },
    })
  }

  try {
    const loadFonts = options.loadFonts ?? loadKoreanSubsetFonts
    const fonts = await loadFonts([
      card.badge,
      card.title,
      card.subtitle,
      card.mapTitle,
      card.legendCenterLabel,
      ...card.kpis.flatMap((k) => [k.label, k.value]),
    ])

    const rendered = await ImageResponse.create(renderCardElement(card), {
      width: OG_WIDTH,
      height: OG_HEIGHT,
      format: 'png',
      fonts,
      headers: {
        'Cache-Control': CACHE_CONTROL,
      },
    })
    const bytes = await rendered.arrayBuffer()
    const response = new Response(bytes, {
      status: 200,
      headers: {
        'Content-Type': 'image/png',
        'Cache-Control': CACHE_CONTROL,
      },
    })

    if (cache) {
      const putPromise = cache.put(cacheKey, response.clone())
      if (ctx) ctx.waitUntil(putPromise)
      else await putPromise
    }

    return response
  } catch (err) {
    console.warn('[og-handler] PNG generation failed, redirecting to fallback:', err)
    return new Response(null, {
      status: 302,
      headers: {
        Location: FALLBACK_OG_URL,
        'Cache-Control': 'public, max-age=60',
      },
    })
  }
}
