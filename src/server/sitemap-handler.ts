import { PARKING_REGIONS } from '@/lib/parking-regions'
import { PARKING_VISIT_CHECKS } from '@/lib/parking-visit-checks'
import { parkingPath } from '@/lib/slug'
import { VERIFIED_PARKING_GUIDES } from '@/lib/verified-parking-guides'

const SITE = 'https://easy-parking.xyz'
// /sitemap-pages.xml은 같은 내용을 다른 주소로 내보낸다. Search Console이 /sitemap.xml에
// 남긴 "가져올 수 없음" 기록을 피해 새 항목으로 제출하기 위한 별칭이다. robots.txt에는 올리지 않는다.
const SERVED = new Set(['/sitemap.xml', '/sitemap-pages.xml'])
const LEGACY = /^\/sitemap-(?:index|parking|priority|static|near|test|[0-4])\.xml$/
// 홈, 목록, 지역 허브는 확인된 변경일이다. 사이트맵 제출일이나 빌드일로 올리지 않는다.
const HUB_LASTMOD = '2026-12-09'

type Entry = { path: string; lastmod: string }

// 정적 목록: 홈, 탐색 목록, 지역 허브. D1 조회가 필요 없다.
const hubs: Entry[] = [
  { path: '/', lastmod: HUB_LASTMOD },
  { path: '/wiki/all', lastmod: HUB_LASTMOD },
  { path: '/near', lastmod: HUB_LASTMOD },
  ...PARKING_REGIONS.map(({ label }) => ({
    path: `/wiki/region/${encodeURIComponent(label)}`,
    lastmod: HUB_LASTMOD,
  })),
]

// 홈에 직접 연결한 두 목록. lastmod는 안내 본문이 바뀐 날이다.
const lots: Entry[] = [...VERIFIED_PARKING_GUIDES, ...PARKING_VISIT_CHECKS].map((lot) => ({
  path: parkingPath(lot),
  lastmod: lot.contentUpdatedAt,
}))

const toXml = (entries: Entry[]) => `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries.map(({ path, lastmod }) => `  <url><loc>${SITE}${path}</loc><lastmod>${lastmod}</lastmod></url>`).join('\n')}
</urlset>`

const date = (raw: string | null | undefined) =>
  raw?.match(/^\d{4}-\d{2}-\d{2}/)?.[0] ?? HUB_LASTMOD

// 목적지 페이지(/near/…)는 행이 있으면 발행이다. 작은 테이블 한 번 조회뿐이다.
// 조회가 실패해도 사이트맵은 나머지 주소로 응답한다. 검색엔진이 다시 못 가져오는 일을 피한다.
async function destinationEntries(db: D1Database | undefined): Promise<Entry[]> {
  if (!db) return []
  try {
    const { results } = await db
      .prepare('SELECT slug, updated_at FROM destinations ORDER BY id')
      .all<{ slug: string; updated_at: string | null }>()
    return results.map(({ slug, updated_at }) => ({
      path: `/near/${encodeURI(slug)}`,
      lastmod: date(updated_at),
    }))
  } catch {
    return []
  }
}

export async function handleSitemap(
  pathname: string,
  method: string,
  db?: D1Database,
): Promise<Response> {
  if (LEGACY.test(pathname)) return Response.redirect(`${SITE}/sitemap.xml`, 301)
  if (!SERVED.has(pathname)) return new Response(null, { status: 404 })
  const xml = toXml([...hubs, ...(await destinationEntries(db)), ...lots])
  return new Response(method === 'HEAD' ? null : xml, {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  })
}
