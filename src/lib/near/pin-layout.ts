/** 역 페이지 지도에서 어떤 핀에 요금을 쓰고 어떤 핀을 점으로 둘지 정한다 */

export interface PinInput {
  id: string
  lat: number
  lng: number
  /** 핀에 쓸 글자. 없으면 언제나 점이다 */
  label: string | null
}

interface Rect {
  left: number
  right: number
  top: number
  bottom: number
}

/** 웹 메르카토르 화면 좌표(px). 네이버 지도의 줌도 256px 타일 기준이라 간격이 맞는다 */
export function toPixel(lat: number, lng: number, zoom: number): { x: number; y: number } {
  const scale = 256 * 2 ** zoom
  const sin = Math.sin((lat * Math.PI) / 180)
  return {
    x: ((lng + 180) / 360) * scale,
    y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * scale,
  }
}

export const PIN_HEIGHT = 26
export const PIN_TAIL = 5
const GAP = 3

/** 글자 수로 어림한 핀 너비. 12px 굵은 글씨 기준 한글 12px, 숫자 7.5px, 쉼표 4px */
export function pinWidth(label: string): number {
  let w = 16
  for (const ch of label) w += /[가-힣]/.test(ch) ? 12 : ch === ',' ? 4 : 7.5
  return Math.ceil(w)
}

function rectOf(x: number, y: number, width: number): Rect {
  return {
    left: x - width / 2 - GAP,
    right: x + width / 2 + GAP,
    top: y - PIN_TAIL - PIN_HEIGHT - GAP,
    bottom: y + GAP,
  }
}

function overlaps(a: Rect, b: Rect): boolean {
  return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom
}

/**
 * 앞에 있는 핀부터 자리를 잡고, 겹치는 핀은 점으로 돌린다.
 * 목록과 같은 순서로 넘기면 「싼 순」일 때 싼 곳의 요금이 먼저 보인다.
 */
export function pickLabeledPins(
  pins: PinInput[],
  zoom: number,
  reserved: { lat: number; lng: number; label: string }[] = [],
  /** 단추가 덮는 자리. 지도 가운데(origin)에서 잰 px */
  blocked?: Rect,
  origin: { lat: number; lng: number } | undefined = reserved[0],
): Set<string> {
  const placed = reserved.map((r) => {
    const { x, y } = toPixel(r.lat, r.lng, zoom)
    return rectOf(x, y, pinWidth(r.label))
  })
  if (blocked && origin) {
    const c = toPixel(origin.lat, origin.lng, zoom)
    placed.push({
      left: c.x + blocked.left,
      right: c.x + blocked.right,
      top: c.y + blocked.top,
      bottom: c.y + blocked.bottom,
    })
  }
  const labeled = new Set<string>()
  for (const pin of pins) {
    if (!pin.label) continue
    const { x, y } = toPixel(pin.lat, pin.lng, zoom)
    const rect = rectOf(x, y, pinWidth(pin.label))
    if (placed.some((p) => overlaps(p, rect))) continue
    placed.push(rect)
    labeled.add(pin.id)
  }
  return labeled
}

/** 처음 화면에 최소 8곳이 들어오는 가장 가까운 줌 */
export function pickInitialZoom(
  center: { lat: number; lng: number },
  pins: { lat: number; lng: number }[],
  size: { width: number; height: number },
): number {
  for (const zoom of [16, 15]) {
    const c = toPixel(center.lat, center.lng, zoom)
    const visible = pins.filter((p) => {
      const { x, y } = toPixel(p.lat, p.lng, zoom)
      return Math.abs(x - c.x) <= size.width / 2 && Math.abs(y - c.y) <= size.height / 2
    }).length
    if (visible >= 8) return zoom
  }
  return 14
}

/** 핀이 지도 밖으로 잘리지 않게 두는 여백(px). 핀은 좌표 위쪽으로 그려진다 */
const FIT_PAD = { x: 34, top: PIN_HEIGHT + PIN_TAIL + 6, bottom: 14 }

/** 모든 핀이 한 번에 들어오는 가장 가까운 줌과 가운데. 몇 곳만 견주는 가이드 지도에서 쓴다 */
export function pickFitView(
  points: { lat: number; lng: number }[],
  size: { width: number; height: number },
): { zoom: number; center: { lat: number; lng: number } } {
  for (let zoom = 17; ; zoom--) {
    const px = points.map((p) => toPixel(p.lat, p.lng, zoom))
    const left = Math.min(...px.map((p) => p.x)) - FIT_PAD.x
    const right = Math.max(...px.map((p) => p.x)) + FIT_PAD.x
    const top = Math.min(...px.map((p) => p.y)) - FIT_PAD.top
    const bottom = Math.max(...px.map((p) => p.y)) + FIT_PAD.bottom
    if (zoom > 13 && (right - left > size.width || bottom - top > size.height)) continue
    const scale = 256 * 2 ** zoom
    return {
      zoom,
      center: {
        lng: ((left + right) / 2 / scale) * 360 - 180,
        lat: (Math.atan(Math.sinh(Math.PI * (1 - (top + bottom) / scale))) * 180) / Math.PI,
      },
    }
  }
}
