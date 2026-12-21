import type { EditorialGuide } from '@/lib/editorial-guides'
import { getGuideCanonicalUrl } from '@/lib/editorial-guides'
import { getGuideOgImageUrl } from '@/lib/og-image'
import { SITE_NAME, SITE_SEO_NAME, SITE_URL } from '@/lib/site'

export function buildGuideArticleJsonLd(guide: EditorialGuide, lotCount: number) {
  const url = getGuideCanonicalUrl(guide.slug)
  return {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: guide.title,
    description: guide.metaDescription,
    inLanguage: 'ko',
    datePublished: guide.publishedAt,
    dateModified: guide.updatedAt,
    mainEntityOfPage: { '@type': 'WebPage', '@id': url },
    url,
    image: getGuideOgImageUrl(guide.slug),
    author: {
      '@type': 'Organization',
      name: SITE_SEO_NAME,
      alternateName: SITE_NAME,
      url: SITE_URL,
      logo: {
        '@type': 'ImageObject',
        url: `${SITE_URL}/favicon-512.png`,
      },
    },
    publisher: {
      '@type': 'Organization',
      name: SITE_SEO_NAME,
      alternateName: SITE_NAME,
      url: SITE_URL,
      logo: {
        '@type': 'ImageObject',
        url: `${SITE_URL}/favicon-512.png`,
      },
    },
    about: {
      '@type': 'Place',
      name: guide.destinationName,
      ...(lotCount > 0
        ? { description: `${guide.destinationName} 반경 1km 주차장 ${lotCount}곳` }
        : {}),
    },
  }
}

export function buildGuideFaqJsonLd(guide: EditorialGuide) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: guide.faqs.map((item) => ({
      '@type': 'Question',
      name: item.q,
      acceptedAnswer: {
        '@type': 'Answer',
        text: item.a,
      },
    })),
  }
}

export function buildGuideBreadcrumbJsonLd(guide: EditorialGuide) {
  const items = [
    { name: '홈', url: `${SITE_URL}/` },
    { name: '주차 가이드', url: `${SITE_URL}/guides` },
    { name: `${guide.destinationName} 주차 가이드`, url: getGuideCanonicalUrl(guide.slug) },
  ]
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: item.name,
      item: item.url,
    })),
  }
}

export function buildGuideIndexJsonLd(guides: EditorialGuide[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: '핵심 목적지 주차 가이드 (2026)',
    description:
      '주요 지하철역·상권의 주차장 추천, 시간별 예상 요금 비교, 공식 확인 할인 조건과 주의사항을 정리했습니다.',
    url: `${SITE_URL}/guides`,
    inLanguage: 'ko',
    mainEntity: {
      '@type': 'ItemList',
      numberOfItems: guides.length,
      itemListElement: guides.map((guide, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        url: getGuideCanonicalUrl(guide.slug),
        name: guide.title,
      })),
    },
  }
}
