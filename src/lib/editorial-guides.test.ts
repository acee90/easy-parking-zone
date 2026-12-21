import { describe, expect, it } from 'vitest'
import {
  EDITORIAL_GUIDES,
  GUIDE_INDEX_LASTMOD,
  getEditorialGuide,
  getEditorialGuideByDestinationId,
  getGuideCanonicalUrl,
  guidePath,
} from './editorial-guides'
import {
  buildGuideArticleJsonLd,
  buildGuideBreadcrumbJsonLd,
  buildGuideFaqJsonLd,
  buildGuideIndexJsonLd,
} from './guide-jsonld'

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/
const ASCII_SLUG = /^[a-z0-9-]+$/

describe('에디토리얼 주차 가이드 데이터', () => {
  it('13개 가이드의 슬러그·목적지 ID가 중복 없이 유효하다', () => {
    expect(EDITORIAL_GUIDES).toHaveLength(13)
    expect(GUIDE_INDEX_LASTMOD).toMatch(ISO_DATE)

    const slugs = EDITORIAL_GUIDES.map((g) => g.slug)
    const destIds = EDITORIAL_GUIDES.map((g) => g.destinationId)
    expect(new Set(slugs).size).toBe(EDITORIAL_GUIDES.length)
    expect(new Set(destIds).size).toBe(EDITORIAL_GUIDES.length)

    for (const guide of EDITORIAL_GUIDES) {
      expect(guide.slug).toMatch(ASCII_SLUG)
      expect(guide.destinationId).toMatch(/^D-\d{4,}$/)
      expect(guide.publishedAt).toMatch(ISO_DATE)
      expect(guide.updatedAt).toMatch(ISO_DATE)
      expect(guide.title.length).toBeGreaterThanOrEqual(10)
      expect(guide.metaDescription.length).toBeGreaterThanOrEqual(20)
      expect(guide.lead.length).toBeGreaterThanOrEqual(20)
      expect(guide.picks.length).toBeGreaterThanOrEqual(3)
      expect(guide.comparisonLotIds.length).toBeGreaterThanOrEqual(4)
      expect(new Set(guide.comparisonLotIds).size).toBe(guide.comparisonLotIds.length)
      expect(guide.checkpoints.length).toBeGreaterThanOrEqual(3)
      expect(guide.faqs.length).toBeGreaterThanOrEqual(3)
      expect(guide.relatedSlugs.length).toBeGreaterThanOrEqual(2)

      for (const pick of guide.picks) {
        expect(guide.comparisonLotIds).toContain(pick.lotId)
      }
      for (const rel of guide.relatedSlugs) {
        expect(rel).not.toBe(guide.slug)
        expect(slugs).toContain(rel)
      }
    }
  })

  it('슬러그 및 목적지 ID 조회 헬퍼와 경로 생성이 일관된다', () => {
    const seongsu = getEditorialGuide('seongsu-station')
    expect(seongsu?.destinationId).toBe('D-0152')
    expect(getEditorialGuideByDestinationId('D-0152')?.slug).toBe('seongsu-station')
    expect(getEditorialGuide('non-existent')).toBeUndefined()
    expect(guidePath('seongsu-station')).toBe('/guides/seongsu-station')
    expect(getGuideCanonicalUrl('seongsu-station')).toBe(
      'https://easy-parking.xyz/guides/seongsu-station',
    )
  })
})

describe('에디토리얼 가이드 JSON-LD', () => {
  const guide = getEditorialGuide('seongsu-station')
  if (!guide) throw new Error('seongsu-station 가이드 누락')

  it('BlogPosting·FAQPage·BreadcrumbList·CollectionPage 스키마를 만든다', () => {
    const article = buildGuideArticleJsonLd(guide, 16)
    expect(article['@type']).toBe('BlogPosting')
    expect(article.headline).toBe(guide.title)
    expect(article.datePublished).toBe(guide.publishedAt)
    expect(article.dateModified).toBe(guide.updatedAt)
    expect(article.url).toBe('https://easy-parking.xyz/guides/seongsu-station')
    expect(article.about.name).toBe('성수역')

    const faq = buildGuideFaqJsonLd(guide)
    expect(faq['@type']).toBe('FAQPage')
    expect(faq.mainEntity).toHaveLength(guide.faqs.length)
    expect(faq.mainEntity[0]?.['@type']).toBe('Question')
    expect(faq.mainEntity[0]?.acceptedAnswer['@type']).toBe('Answer')

    const breadcrumb = buildGuideBreadcrumbJsonLd(guide)
    expect(breadcrumb['@type']).toBe('BreadcrumbList')
    expect(breadcrumb.itemListElement).toHaveLength(3)
    expect(breadcrumb.itemListElement[1]?.item).toBe('https://easy-parking.xyz/guides')

    const index = buildGuideIndexJsonLd(EDITORIAL_GUIDES)
    expect(index['@type']).toBe('CollectionPage')
    expect(index.mainEntity.numberOfItems).toBe(EDITORIAL_GUIDES.length)
  })
})
