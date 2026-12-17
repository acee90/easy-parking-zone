import { PARKING_VISIT_CHECKS } from '@/lib/parking-visit-checks'
import { parkingPath } from '@/lib/slug'
import { VERIFIED_PARKING_GUIDES } from '@/lib/verified-parking-guides'

const SITE = 'https://easy-parking.xyz'
// /sitemap-pages.xml은 같은 내용을 다른 주소로 내보낸다. Search Console이 /sitemap.xml에
// 남긴 "가져올 수 없음" 기록을 피해 새 항목으로 제출하기 위한 별칭이다. robots.txt에는 올리지 않는다.
const SERVED = new Set(['/sitemap.xml', '/sitemap-pages.xml'])
const LEGACY = /^\/sitemap-(?:index|parking|priority|static|near|test|[0-4])\.xml$/

// 홈에 직접 연결한 두 목록만 발행한다. 최초 요청에도 D1 집계나 하위 파일이 필요 없다.
// lastmod는 안내 본문이 바뀐 날이다. 빌드 날짜나 사이트맵 제출일로 갱신하지 않는다.
const entries = [...VERIFIED_PARKING_GUIDES, ...PARKING_VISIT_CHECKS]
  .map(
    (lot) =>
      `  <url><loc>${SITE}${parkingPath(lot)}</loc><lastmod>${lot.contentUpdatedAt}</lastmod></url>`,
  )
  .join('\n')

const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries}
</urlset>`

export function handleSitemap(pathname: string, method: string): Response {
  if (LEGACY.test(pathname)) return Response.redirect(`${SITE}/sitemap.xml`, 301)
  if (!SERVED.has(pathname)) return new Response(null, { status: 404 })
  return new Response(method === 'HEAD' ? null : xml, {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  })
}
