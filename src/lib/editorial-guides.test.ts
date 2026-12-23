import { describe, expect, it } from 'vitest'
import {
  EDITORIAL_GUIDES,
  GUIDE_AREAS,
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
  it('목록용 필드가 채워져 있고 묶음마다 4편 이하다', () => {
    for (const area of GUIDE_AREAS) {
      const count = EDITORIAL_GUIDES.filter((g) => g.area === area).length
      expect(count, area).toBeGreaterThan(0)
      expect(count, area).toBeLessThanOrEqual(4)
    }
    for (const guide of EDITORIAL_GUIDES) {
      expect(GUIDE_AREAS).toContain(guide.area)
      expect(guide.topic.length, guide.slug).toBeLessThanOrEqual(20)
      // 목록에서 자르지 않고 모두 보여 주므로 모바일(390px, 한 줄 약 21자) 세 줄을 넘지 않게 한다
      expect(guide.summary.length, guide.slug).toBeLessThanOrEqual(60)
      expect(guide.beginnerNote.length, guide.slug).toBeGreaterThan(10)
      // 상세 첫 화면에서 추천 카드가 함께 보이도록 세 줄 안에 끝낸다
      expect(guide.conclusion.length, guide.slug).toBeLessThanOrEqual(60)
      expect(guide.conclusion, guide.slug).not.toMatch(/\d[\d,]*\s*원/)
      expect(guide.topic).not.toMatch(/\(\d{4}\)/)
      // 금액은 출처 라벨이 붙는 keyFact 한 곳에만 둔다 (요약 문장에 출처 없는 숫자 금지)
      expect(guide.summary, guide.slug).not.toMatch(/\d[\d,]*\s*원/)
      expect(
        guide.picks.map((pick) => pick.lotId),
        guide.slug,
      ).toContain(guide.keyFact.lotId)
      // 목록 문구는 초보 기준의 쉬운 말로 쓴다
      for (const text of [
        guide.topic,
        guide.summary,
        guide.conclusion,
        guide.beginnerNote,
        guide.keyFact.text,
      ]) {
        expect(text, guide.slug).not.toMatch(/노상|노외|일 최대|회차/)
      }
    }
  })

  it('13개 가이드의 슬러그·목적지 ID가 중복 없이 유효하다', () => {
    expect(EDITORIAL_GUIDES).toHaveLength(13)
    expect(GUIDE_INDEX_LASTMOD).toBe(
      EDITORIAL_GUIDES.map((g) => g.updatedAt)
        .sort()
        .at(-1),
    )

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
