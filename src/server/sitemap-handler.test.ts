import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { ParkingVisitLinks } from '@/components/wiki/ParkingVisitLinks'
import { VerifiedGuideLinks } from '@/components/wiki/VerifiedGuideLinks'
import { EDITORIAL_GUIDES, GUIDE_INDEX_LASTMOD, guidePath } from '@/lib/editorial-guides'
import { districtPath } from '@/lib/parking-regions'
import { PARKING_VISIT_CHECKS } from '@/lib/parking-visit-checks'
import { parseIdFromSlug } from '@/lib/slug'
import { VERIFIED_PARKING_GUIDES } from '@/lib/verified-parking-guides'
import { handleSitemap } from './sitemap-handler'

vi.mock('./cache-json', () => ({
  sharedJson: (_key: string, _ttl: number, load: () => Promise<unknown>) => load(),
}))

const site = 'https://easy-parking.xyz'

type LotRow = { id: string; name: string; updated_at: string | null; address?: string }

function fakeDb(
  destinations: { slug: string; updated_at: string | null }[] | Error,
  lots: LotRow[] | Error = [],
) {
  return {
    prepare: (query: string) => ({
      all: async () => {
        const result = query.includes('FROM destinations') ? destinations : lots
        if (result instanceof Error) throw result
        return { results: result }
      },
    }),
  } as unknown as D1Database
}

describe('단일 주차장 사이트맵', () => {
  it('robots.txt는 새 사이트맵만 알리고 기존 크롤링 허용 정책을 유지한다', () => {
    const robots = readFileSync('public/robots.txt', 'utf8')
    expect(robots.match(/^Sitemap:.*$/gim)).toEqual([`Sitemap: ${site}/sitemap-pages.xml`])
    for (const agent of ['*', 'Yeti']) {
      expect(robots).toContain(`User-agent: ${agent}\nAllow: /\nDisallow: /admin/`)
    }
  })

  it('홈과 탐색 목록, 지역 허브, 가이드, 목적지, 안내 상세 23곳을 중복 없이 발행한다', async () => {
    const db = fakeDb([
      { slug: '강남역', updated_at: '2026-12-01 03:00:00' },
      { slug: '성수역', updated_at: null },
    ])
    const response = await handleSitemap('/sitemap.xml', 'GET', db)
    expect(response.status).toBe(200)
    expect(response.headers.get('Content-Type')).toBe('application/xml; charset=utf-8')
    const doc = new DOMParser().parseFromString(await response.text(), 'application/xml')
    expect(doc.documentElement.localName).toBe('urlset')
    expect(doc.documentElement.namespaceURI).toBe('http://www.sitemaps.org/schemas/sitemap/0.9')
    const entries = [...doc.documentElement.children]
    for (const entry of entries) expect(entry.localName).toBe('url')
    const urls = entries.map((entry) => entry.querySelector('loc')?.textContent ?? '')
    expect(new Set(urls).size).toBe(urls.length)
    expect(urls).toContain(`${site}/`)
    expect(urls).toContain(`${site}/wiki/all`)
    expect(urls).toContain(`${site}/near`)
    expect(urls).toContain(`${site}/guides`)
    expect(urls).toContain(`${site}/wiki/region/${encodeURIComponent('서울')}`)
    expect(urls).toContain(`${site}/near/${encodeURI('강남역')}`)
    expect(urls).toContain(`${site}/near/${encodeURI('성수역')}`)
    const guideIndexEntry = entries.find(
      (entry) => entry.querySelector('loc')?.textContent === `${site}/guides`,
    )
    expect(guideIndexEntry?.querySelector('lastmod')?.textContent).toBe(GUIDE_INDEX_LASTMOD)
    for (const guide of EDITORIAL_GUIDES) {
      const target = `${site}${guidePath(guide.slug)}`
      const entry = entries.find((e) => e.querySelector('loc')?.textContent === target)
      expect(entry, target).toBeTruthy()
      expect(entry?.querySelector('lastmod')?.textContent).toBe(guide.updatedAt)
    }
    const lots = [...VERIFIED_PARKING_GUIDES, ...PARKING_VISIT_CHECKS]
    const details = urls.filter((url) => {
      const { pathname } = new URL(url)
      return pathname.startsWith('/wiki/') && parseIdFromSlug(decodeURIComponent(pathname.slice(6)))
    })
    expect(lots).toHaveLength(23)
    expect(details).toHaveLength(lots.length)
    expect(details.some((url) => url.includes('KA-2056009871'))).toBe(true)
    const html =
      renderToStaticMarkup(createElement(VerifiedGuideLinks)) +
      renderToStaticMarkup(createElement(ParkingVisitLinks))
    const links = new DOMParser().parseFromString(html, 'text/html').querySelectorAll('a')
    expect(details.sort()).toEqual(
      [...links].map((link) => site + link.getAttribute('href')).sort(),
    )
  })

  it('색인을 허용한 상세를 안내 상세와 중복 없이 싣는다', async () => {
    const guide = VERIFIED_PARKING_GUIDES[0]
    const db = fakeDb(
      [],
      [
        { id: guide.id, name: guide.name, updated_at: '2026-09-04' },
        { id: 'KA-20587392', name: '창경궁 주차장', updated_at: '2026-09-04' },
        { id: 'KA-1', name: 'A&amp;B 주차장', updated_at: null },
      ],
    )
    const body = await (await handleSitemap('/sitemap-pages.xml', 'GET', db)).text()
    expect(body).toContain(
      `<loc>${site}${encodeURI('/wiki/창경궁-주차장-KA-20587392')}</loc><lastmod>2026-09-04</lastmod>`,
    )
    expect(body).toContain(`<loc>${site}${encodeURI('/wiki/AB-주차장-KA-1')}</loc>`)
    expect(body.split(`-${guide.id}</loc>`)).toHaveLength(2)
  })

  it('상세가 5곳 이상인 시군구 페이지만 싣는다', async () => {
    const lots = (count: number, address: string, prefix: string) =>
      Array.from({ length: count }, (_, i) => ({
        id: `KA-${prefix}${i}`,
        name: '공영주차장',
        updated_at: null,
        address,
      }))
    const db = fakeDb(
      [],
      [...lots(5, '부산광역시 중구 중앙동 1', '1'), ...lots(4, '대구 중구 동인동 1', '2')],
    )
    const body = await (await handleSitemap('/sitemap-pages.xml', 'GET', db)).text()
    expect(body).toContain(`<loc>${site}${districtPath('부산', '중구')}</loc>`)
    expect(body).not.toContain(districtPath('대구', '중구'))
  })

  it('상세 조회가 실패해도 나머지 주소로 응답한다', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const db = fakeDb([{ slug: '강남역', updated_at: null }], new Error('D1 down'))
    const response = await handleSitemap('/sitemap.xml', 'GET', db)
    expect(response.status).toBe(200)
    expect(await response.text()).toContain('/near/')
  })

  it('목적지 조회가 실패해도 나머지 주소로 응답한다', async () => {
    const response = await handleSitemap('/sitemap.xml', 'GET', fakeDb(new Error('D1 down')))
    expect(response.status).toBe(200)
    const body = await response.text()
    expect(body).toContain(`<loc>${site}/</loc>`)
    expect(body).not.toContain('/near/')
  })

  it('HEAD는 본문 없이 XML 헤더를 응답한다', async () => {
    const response = await handleSitemap('/sitemap.xml', 'HEAD')
    expect(response.status).toBe(200)
    expect(response.headers.get('Content-Type')).toContain('application/xml')
    expect(await response.text()).toBe('')
  })

  it.each([
    'index',
    '0',
    '1',
    '2',
    '3',
    '4',
    'near',
    'static',
    'parking',
    'priority',
    'test',
  ])('이전에 발행한 sitemap-%s.xml 경로는 새 파일로 바로 이동한다', async (id) => {
    const response = await handleSitemap(`/sitemap-${id}.xml`, 'GET')
    expect(response.status).toBe(301)
    expect(response.headers.get('Location')).toBe(`${site}/sitemap-pages.xml`)
  })

  it('sitemap-pages.xml 별칭은 sitemap.xml과 같은 본문을 응답한다', async () => {
    const alias = await handleSitemap('/sitemap-pages.xml', 'GET')
    expect(alias.status).toBe(200)
    expect(alias.headers.get('Content-Type')).toBe('application/xml; charset=utf-8')
    expect(await alias.text()).toBe(await (await handleSitemap('/sitemap.xml', 'GET')).text())
  })

  it('알 수 없는 파일은 404를 반환한다', async () => {
    expect((await handleSitemap('/sitemap-999.xml', 'GET')).status).toBe(404)
    expect((await handleSitemap('/sitemap/invalid', 'GET')).status).toBe(404)
  })
})
