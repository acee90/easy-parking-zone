import { makeParkingSlug, parseIdFromSlug } from '@/lib/slug'

/** 기존 지도 북마크를 같은 장소의 정식 주소로 보낸다. 일반 홈 요청은 여기서 처리하지 않는다. */
export async function redirectLegacyMap(request: Request, url: URL, db: D1Database) {
  const isMap = url.pathname === '/map' || url.pathname === '/map/'
  if (!isMap && url.pathname !== '/') return null
  if (request.method !== 'GET' && request.method !== 'HEAD') return null

  const lotId = url.searchParams.get('lotId')
  const near = url.searchParams.get('near')
  const moved = (path: string) => new Response(null, { status: 301, headers: { Location: path } })
  if (!lotId && !near) return isMap ? moved('/wiki') : null

  if (lotId && lotId.length <= 64 && parseIdFromSlug(lotId) === lotId) {
    type LotTarget = { id: string; name: string }
    const lot =
      (await db
        .prepare('SELECT id, name FROM parking_lots WHERE id = ?')
        .bind(lotId)
        .first<LotTarget>()) ??
      (await db
        .prepare(
          'SELECT p.id, p.name FROM lot_redirects r JOIN parking_lots p ON p.id = r.to_id WHERE r.from_id = ?',
        )
        .bind(lotId)
        .first<LotTarget>())
    if (lot) return moved(`/wiki/${encodeURIComponent(makeParkingSlug(lot.name, lot.id))}`)
  }
  if (near && /^D-\d{1,8}$/.test(near)) {
    const dest = await db
      .prepare('SELECT slug FROM destinations WHERE id = ?')
      .bind(near)
      .first<{ slug: string }>()
    if (dest) return moved(`/near/${encodeURIComponent(dest.slug)}`)
  }

  const body =
    '<!doctype html><html lang="ko"><meta charset="utf-8"><title>장소를 찾을 수 없습니다 | 쉬운주차장</title><main><h1>장소를 찾을 수 없습니다</h1><p><a href="/near">목적지별 주차장 찾기</a> · <a href="/wiki">전국 주차장 둘러보기</a></p></main></html>'
  return new Response(request.method === 'HEAD' ? null : body, {
    status: 404,
    headers: { 'Content-Type': 'text/html; charset=utf-8' },
  })
}
