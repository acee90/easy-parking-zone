import { describe, expect, it } from 'vitest'
import { makeParkingSlug, parseIdFromSlug } from '../lib/slug'
import {
  explainError,
  lotReport,
  parseLotPath,
  rankLots,
  readCredentials,
  readOptions,
  runReport,
  toDetailText,
  toPublicMarkdown,
  // @ts-expect-error 타입 선언 없는 .mjs 스크립트
} from '../../scripts/ga4-top-lots.mjs'
// @ts-expect-error 타입 선언 없는 .mjs 스크립트
import { refreshTokenParams } from '../../scripts/gsc-index-status.mjs'
// @ts-expect-error 타입 선언 없는 .mjs 스크립트
import { buildAuthUrl, TARGETS } from '../../scripts/gsc-oauth-token.mjs'

const reply = (status: number, body: unknown) => ({
  ok: status < 400,
  status,
  json: async () => body,
})

describe('GA4 경로를 주차장으로 바꾸기', () => {
  it('모든 id 형식에서 slug.ts와 같은 id를 꺼낸다', () => {
    const ids = ['118-2-000081', 'KA-365568988', 'NV-1271061502_375049322', 'MODU-260445', 'HP-1']
    for (const id of ids) {
      const slug = makeParkingSlug('서울역 공영주차장 (지하 2층)', id)
      expect(parseLotPath(`/wiki/${slug}`)?.id).toBe(id)
      expect(parseLotPath(`/wiki/${encodeURIComponent(slug)}`)?.id).toBe(id)
      expect(parseIdFromSlug(slug)).toBe(id)
    }
  })

  it('주차장 상세가 아닌 경로는 버린다', () => {
    for (const path of [
      '/',
      '/wiki/all',
      '/wiki/region/서울',
      '/near/석촌역-D-0001',
      '/wiki/석촌역-KA-1/reviews',
      '/wiki/%E0%A4%A',
      '(other)',
    ]) {
      expect(parseLotPath(path)).toBeNull()
    }
  })

  it('꾸며 보낸 경로의 링크·멘션·표 문자를 지운다', () => {
    expect(parseLotPath('/wiki/a](https:%2F%2Fevil.test)-KA-1')).toBeNull()
    const md = toPublicMarkdown(rankLots([{ path: '/wiki/@a](x)|<b>`-KA-1', views: 1 }]), {
      days: 90,
    })
    expect(md.split('\n').at(-2)).toBe(
      '| 1 | [a(x)b](https://easy-parking.xyz/wiki/a%28x%29b-KA-1) | `KA-1` |',
    )
  })
})

describe('순위', () => {
  const rows = [
    { path: '/wiki/옛이름-KA-1', views: 40_001 },
    { path: '/wiki/나-KA-2', views: 70_003 },
    { path: `/wiki/${encodeURIComponent('새-이름-KA-1')}`, views: 50_007 },
    { path: '/wiki/all', views: 999_999 },
    { path: '/wiki/다-118-2-000081', views: 5 },
  ]

  it('같은 주차장의 경로를 합쳐 많은 순으로 매기고 개수를 자른다', () => {
    expect(rankLots(rows, 2)).toEqual([
      { rank: 1, id: 'KA-1', name: '새-이름', views: 90_008 },
      { rank: 2, id: 'KA-2', name: '나', views: 70_003 },
    ])
  })

  it('공개되는 글은 조회 수가 달라도 순위가 같으면 똑같다', () => {
    const lots = rankLots(rows)
    const other = lots.map((lot: { views: number }) => ({ ...lot, views: lot.views * 7 + 3 }))
    const md = toPublicMarkdown(lots, { days: 90 })
    expect(md).toBe(toPublicMarkdown(other, { days: 90 }))
    for (const n of ['90008', '90,008', '70003', '70,003']) expect(md).not.toContain(n)
    expect(md).toContain('| 1 | [새 이름](https://easy-parking.xyz/wiki/')
  })
})

describe('설정과 인증', () => {
  it('CI에서는 숫자 출력을 거부한다', () => {
    expect(() => readOptions({ GITHUB_ACTIONS: 'true' }, ['--detail'])).toThrow('--detail')
    expect(() => readOptions({ CI: '1' }, ['--detail'])).toThrow('--detail')
    expect(readOptions({}, ['--detail']).detail).toBe(true)
    expect(readOptions({ GITHUB_ACTIONS: 'true' }, []).detail).toBe(false)
  })

  it('빈 입력은 기본값을 쓰고 잘못된 값은 알려 준다', () => {
    expect(readOptions({ GA4_DAYS: '', GA4_TOP: '' }, [])).toMatchObject({
      propertyId: '527471441',
      days: 90,
      top: 30,
    })
    expect(() => readOptions({ GA4_TOP: '0' }, [])).toThrow('GA4_TOP')
    expect(() => readOptions({ GA4_DAYS: 'x' }, [])).toThrow('GA4_DAYS')
    expect(() => readOptions({ GA4_PROPERTY_ID: 'G-7FB' }, [])).toThrow('GA4_PROPERTY_ID')
  })

  it('인증 값이 깨져 있어도 오류에 값을 담지 않는다', () => {
    let message = ''
    try {
      readCredentials({ GA4_OAUTH_JSON: 'top-secret-value' })
    } catch (error) {
      message = (error as Error).message
    }
    expect(message).toContain('GA4_OAUTH_JSON')
    expect(message).not.toContain('top')
    expect(() => readCredentials({})).toThrow('GA4_OAUTH_JSON')
    expect(() => readCredentials({ GA4_OAUTH_JSON: '{}' })).toThrow('GA4_OAUTH_JSON에 client_id')
    expect(() => refreshTokenParams({})).toThrow('GSC_OAUTH_JSON에 client_id')
  })

  it('동의 주소는 기본이 Search Console이고 GA4는 따로 요청한다', () => {
    const base = { clientId: 'id', redirectUri: 'http://127.0.0.1:1', state: 's', challenge: 'c' }
    const scope = (url: string) => new URL(url).searchParams.get('scope')
    expect(scope(buildAuthUrl(base))).toBe('https://www.googleapis.com/auth/webmasters.readonly')
    expect(scope(buildAuthUrl({ ...base, scope: TARGETS.ga4.scope }))).toBe(
      'https://www.googleapis.com/auth/analytics.readonly',
    )
    expect(TARGETS.gsc.secret).toBe('GSC_OAUTH_JSON')
    expect(TARGETS.ga4.secret).toBe('GA4_OAUTH_JSON')
  })
})

describe('Data API 응답', () => {
  it('여러 페이지를 이어 받고 묶인 행이 있으면 표시한다', async () => {
    const row = (path: string, n: string) => ({
      dimensionValues: [{ value: path }],
      metricValues: [{ value: n }],
    })
    const requests: { url: string; body: { offset: string } }[] = []
    const pages = [
      { rows: [row('/wiki/a-KA-1', '3')], rowCount: 2 },
      { rows: [row('/wiki/b-KA-2', '1')], rowCount: 2, metadata: { dataLossFromOtherRow: true } },
    ]
    const result = await runReport(
      't',
      '123',
      lotReport(90),
      async (url: string, init: { body: string }) => {
        requests.push({ url, body: JSON.parse(init.body) })
        return reply(200, pages[requests.length - 1])
      },
    )
    expect(result).toEqual({
      rows: [
        [['/wiki/a-KA-1'], [3]],
        [['/wiki/b-KA-2'], [1]],
      ],
      incomplete: true,
    })
    expect(requests.map((r) => r.body.offset)).toEqual(['0', '1'])
    expect(requests[0].url).toBe(
      'https://analyticsdata.googleapis.com/v1beta/properties/123:runReport',
    )
  })

  it('권한 오류는 할 일을 알려 주고 구글 문장은 옮기지 않는다', () => {
    const body = (reason: string) => ({
      error: { status: 'PERMISSION_DENIED', message: 'project 12345', details: [{ reason }] },
    })
    expect(explainError(403, body('SERVICE_DISABLED'))).toContain('Data API')
    expect(explainError(403, body('ACCESS_TOKEN_SCOPE_INSUFFICIENT'))).toContain('--ga4')
    expect(explainError(403, body('기타'))).toContain('속성')
    expect(explainError(403, body('기타'))).not.toContain('12345')
  })

  it('월별 표는 없는 이벤트를 0으로 채운다', () => {
    const text = toDetailText(
      [{ rank: 1, id: 'KA-1', name: '가-나', views: 3 }],
      [
        [['202609'], [10, 20]],
        [['202610'], [11, 21]],
      ],
      [[['202609', 'review_prompt_shown'], [7]]],
    )
    expect(text).toContain('1\t3\t가 나\tKA-1')
    expect(text).toContain('202609\t10\t20\t7\t0')
    expect(text).toContain('202610\t11\t21\t0\t0')
  })
})
