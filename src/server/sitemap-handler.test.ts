import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { ParkingVisitLinks } from '@/components/wiki/ParkingVisitLinks'
import { VerifiedGuideLinks } from '@/components/wiki/VerifiedGuideLinks'
import { PARKING_VISIT_CHECKS } from '@/lib/parking-visit-checks'
import { parseIdFromSlug } from '@/lib/slug'
import { VERIFIED_PARKING_GUIDES } from '@/lib/verified-parking-guides'
import { handleSitemap } from './sitemap-handler'

const site = 'https://easy-parking.xyz'

describe('단일 주차장 사이트맵', () => {
  it('robots.txt는 새 사이트맵만 알리고 기존 크롤링 허용 정책을 유지한다', () => {
    const robots = readFileSync('public/robots.txt', 'utf8')
    expect(robots.match(/^Sitemap:.*$/gim)).toEqual([`Sitemap: ${site}/sitemap.xml`])
    for (const agent of ['*', 'Yeti']) {
      expect(robots).toContain(`User-agent: ${agent}\nAllow: /\nDisallow: /admin/`)
    }
  })

  it('홈의 두 안내 목록과 같은 정식 주소만 중복 없이 직접 발행한다', async () => {
    const response = handleSitemap('/sitemap.xml', 'GET')
    expect(response.status).toBe(200)
    expect(response.headers.get('Content-Type')).toBe('application/xml; charset=utf-8')
    const doc = new DOMParser().parseFromString(await response.text(), 'application/xml')
    expect(doc.documentElement.localName).toBe('urlset')
    expect(doc.documentElement.namespaceURI).toBe('http://www.sitemaps.org/schemas/sitemap/0.9')
    const entries = [...doc.documentElement.children]
    const lots = [...VERIFIED_PARKING_GUIDES, ...PARKING_VISIT_CHECKS]
    expect(entries).toHaveLength(21)
    expect(entries).toHaveLength(lots.length)
    const ids = new Set<string>()
    const urls = entries.map((entry) => {
      expect(entry.localName).toBe('url')
      const url = new URL(entry.querySelector('loc')?.textContent ?? '')
      const slug = decodeURIComponent(url.pathname.slice('/wiki/'.length))
      const id = parseIdFromSlug(slug)
      if (!id) throw Error(slug)
      ids.add(id)
      const lot = lots.find((item) => item.id === id)
      expect(entry.querySelector('lastmod')?.textContent).toBe(lot?.contentUpdatedAt)
      return url.href
    })
    expect(ids.size).toBe(entries.length)
    expect(ids.has('KA-2056009871')).toBe(true)
    const html =
      renderToStaticMarkup(createElement(VerifiedGuideLinks)) +
      renderToStaticMarkup(createElement(ParkingVisitLinks))
    const links = new DOMParser().parseFromString(html, 'text/html').querySelectorAll('a')
    expect(urls.sort()).toEqual([...links].map((link) => site + link.getAttribute('href')).sort())
  })

  it('HEAD는 본문 없이 XML 헤더를 응답한다', async () => {
    const response = handleSitemap('/sitemap.xml', 'HEAD')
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
  ])('이전에 발행한 sitemap-%s.xml 경로는 새 파일로 바로 이동한다', (id) => {
    const response = handleSitemap(`/sitemap-${id}.xml`, 'GET')
    expect(response.status).toBe(301)
    expect(response.headers.get('Location')).toBe(`${site}/sitemap.xml`)
  })

  it('sitemap-pages.xml 별칭은 sitemap.xml과 같은 본문을 응답한다', async () => {
    const alias = handleSitemap('/sitemap-pages.xml', 'GET')
    expect(alias.status).toBe(200)
    expect(alias.headers.get('Content-Type')).toBe('application/xml; charset=utf-8')
    expect(await alias.text()).toBe(await handleSitemap('/sitemap.xml', 'GET').text())
  })

  it('알 수 없는 파일은 404를 반환한다', () => {
    expect(handleSitemap('/sitemap-999.xml', 'GET').status).toBe(404)
    expect(handleSitemap('/sitemap/invalid', 'GET').status).toBe(404)
  })
})
