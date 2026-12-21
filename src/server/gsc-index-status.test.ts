import { createVerify, generateKeyPairSync } from 'node:crypto'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  buildJwt,
  classify,
  estimate,
  fetchSeenPages,
  inspect,
  parseSitemapUrls,
  pickAuth,
  pickSample,
  planInspection,
  refreshTokenParams,
  runPool,
  summarize,
  toResult,
  urlKey,
  // @ts-expect-error 타입 선언 없는 .mjs 스크립트
} from '../../scripts/gsc-index-status.mjs'

describe('Search Console 색인 상태 스크립트', () => {
  it('서비스 계정 JWT를 RS256으로 서명한다', () => {
    const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
    const account = {
      client_email: 'bot@example.iam.gserviceaccount.com',
      private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
    }
    const jwt = buildJwt(account, 1_700_000_000)
    const [header, claim, signature] = jwt.split('.')
    expect(JSON.parse(Buffer.from(header, 'base64url').toString())).toEqual({
      alg: 'RS256',
      typ: 'JWT',
    })
    expect(JSON.parse(Buffer.from(claim, 'base64url').toString())).toEqual({
      iss: account.client_email,
      scope: 'https://www.googleapis.com/auth/webmasters.readonly',
      aud: 'https://oauth2.googleapis.com/token',
      iat: 1_700_000_000,
      exp: 1_700_003_600,
    })
    const ok = createVerify('RSA-SHA256')
      .update(`${header}.${claim}`)
      .verify(publicKey, signature, 'base64url')
    expect(ok).toBe(true)
  })

  it('인증 방식을 액세스 토큰, OAuth, 서비스 계정 순으로 고른다', () => {
    const oauth = JSON.stringify({ client_id: 'id', client_secret: 'secret', refresh_token: 'rt' })
    const key = JSON.stringify({ client_email: 'bot@example.iam.gserviceaccount.com' })
    expect(
      pickAuth({ GSC_ACCESS_TOKEN: 't', GSC_OAUTH_JSON: oauth, GSC_SERVICE_ACCOUNT_JSON: key }),
    ).toEqual({ kind: 'token', token: 't' })
    expect(pickAuth({ GSC_OAUTH_JSON: oauth, GSC_SERVICE_ACCOUNT_JSON: key }).kind).toBe('oauth')
    expect(pickAuth({ GSC_OAUTH_JSON: '', GSC_SERVICE_ACCOUNT_JSON: key }).kind).toBe(
      'serviceAccount',
    )
    expect(() => pickAuth({})).toThrow('중 하나가 필요합니다')
  })

  it('리프레시 토큰 교환 요청을 만들고 빠진 값을 알려 준다', () => {
    expect(
      refreshTokenParams({
        type: 'authorized_user',
        client_id: 'id',
        client_secret: 'secret',
        refresh_token: 'rt',
      }),
    ).toEqual({
      grant_type: 'refresh_token',
      client_id: 'id',
      client_secret: 'secret',
      refresh_token: 'rt',
    })
    expect(() => refreshTokenParams({ client_id: 'id', client_secret: 'secret' })).toThrow(
      'refresh_token',
    )
  })

  it('사이트맵 loc를 중복 없이 뽑고 &amp;를 되돌린다', () => {
    const xml = `<urlset>
  <url><loc>https://easy-parking.xyz/wiki/a-KA-1</loc></url>
  <url><loc> https://easy-parking.xyz/wiki/b?x=1&amp;y=2 </loc></url>
  <url><loc>https://easy-parking.xyz/wiki/a-KA-1</loc></url>
</urlset>`
    expect(parseSitemapUrls(xml)).toEqual([
      'https://easy-parking.xyz/wiki/a-KA-1',
      'https://easy-parking.xyz/wiki/b?x=1&y=2',
    ])
  })

  it('API 응답을 평탄화하고 상태별로 집계한다', () => {
    const indexed = toResult('https://e/1', {
      inspectionResult: {
        indexStatusResult: { verdict: 'PASS', coverageState: 'Submitted and indexed' },
      },
    })
    const crawled = toResult('https://e/2', {
      inspectionResult: {
        indexStatusResult: {
          verdict: 'NEUTRAL',
          coverageState: 'Crawled - currently not indexed',
        },
      },
    })
    const empty = toResult('https://e/3', {})
    expect(empty.verdict).toBeNull()
    expect(summarize([indexed, crawled, empty, { url: 'https://e/4', error: 'HTTP 403' }])).toEqual(
      {
        total: 4,
        indexed: 1,
        errors: 1,
        byCoverageState: {
          'Submitted and indexed': 1,
          'Crawled - currently not indexed': 1,
          '(상태 없음)': 1,
        },
      },
    )
    expect(empty.referringUrls).toEqual([])
  })

  it('toResult는 진단 필드(fetch, canonical, sitemap, referringUrls)를 보존한다', () => {
    const detailed = toResult('https://e/detail', {
      inspectionResult: {
        indexStatusResult: {
          verdict: 'NEUTRAL',
          coverageState: 'Crawled - currently not indexed',
          pageFetchState: 'SUCCESSFUL',
          userCanonical: 'https://e/detail',
          googleCanonical: 'https://e/other',
          sitemap: ['https://e/sitemap-pages.xml'],
          referringUrls: ['https://velog.io/post'],
        },
      },
    })
    expect(detailed).toMatchObject({
      pageFetchState: 'SUCCESSFUL',
      userCanonical: 'https://e/detail',
      googleCanonical: 'https://e/other',
      sitemap: ['https://e/sitemap-pages.xml'],
      referringUrls: ['https://velog.io/post'],
    })
  })

  it('runPool은 동시 실행 수를 지키고 입력 순서대로 결과를 돌려준다', async () => {
    let running = 0
    let peak = 0
    const progress: number[] = []
    const items = Array.from({ length: 12 }, (_, i) => i)
    const out = await runPool(
      items,
      4,
      async (n: number) => {
        running += 1
        peak = Math.max(peak, running)
        await new Promise((r) => setTimeout(r, 5 + (n % 3) * 3))
        running -= 1
        return n * 2
      },
      (done: number) => progress.push(done),
    )
    expect(out).toEqual(items.map((n) => n * 2))
    expect(peak).toBe(4)
    expect(progress).toEqual(items.map((_, i) => i + 1))
  })
})

describe('표본 선택과 추정', () => {
  const site = 'https://easy-parking.xyz'

  it('URL을 허브, 목적지, 주차장 상세로 나눈다', () => {
    expect(classify(`${site}/`)).toBe('hub')
    expect(classify(`${site}/wiki/all`)).toBe('hub')
    expect(classify(`${site}/near`)).toBe('hub')
    expect(classify(`${site}/guides`)).toBe('hub')
    expect(classify(`${site}/guides/seongsu-station`)).toBe('guide')
    expect(classify(`${site}/wiki/region/${encodeURIComponent('서울')}`)).toBe('hub')
    expect(classify(`${site}/near/${encodeURI('강남역')}`)).toBe('destination')
    expect(classify(`${site}/wiki/${encodeURIComponent('성수-주차장-KA-1')}`)).toBe('lot')
    expect(classify(`${site}/about`)).toBe('other')
  })

  it('urlKey는 퍼센트 인코딩과 끝 슬래시 차이를 없앤다', () => {
    expect(urlKey(`${site}/near/${encodeURI('강남역')}`)).toBe(`${site}/near/강남역`)
    expect(urlKey(`${site}/near/강남역/`)).toBe(`${site}/near/강남역`)
    expect(urlKey(`${site}/`)).toBe(site)
    expect(urlKey('not a url')).toBe('not a url')
  })

  it('pickSample은 회차마다 다음 구간을 고르고 끝에서 처음으로 돌아간다', () => {
    const items = [0, 1, 2, 3, 4, 5, 6]
    expect(pickSample(items, 3, 0)).toEqual([0, 1, 2])
    expect(pickSample(items, 3, 1)).toEqual([3, 4, 5])
    expect(pickSample(items, 3, 2)).toEqual([6, 0, 1])
    expect(pickSample(items, 0, 5)).toEqual(items)
    expect(pickSample(items, 10, 5)).toEqual(items)
    const covered = new Set([0, 1, 2].flatMap((week) => pickSample(items, 3, week)))
    expect(covered.size).toBe(items.length)
  })

  it('노출된 URL은 검사하지 않고, 나머지에서 유형별 표본을 뽑는다', () => {
    const urls = [
      `${site}/`,
      `${site}/near/${encodeURI('강남역')}`,
      `${site}/near/${encodeURI('성수역')}`,
      `${site}/near/${encodeURI('홍대입구역')}`,
      `${site}/wiki/a-KA-1`,
    ]
    const seen = new Set([`${site}/near/강남역`, site])
    const { byType, plan } = planInspection(urls, seen, { perType: 1, offset: 0 })
    expect(byType.destination).toMatchObject({ total: 3, withImpressions: 1 })
    expect(byType.hub).toMatchObject({ total: 1, withImpressions: 1, unseen: [] })
    expect(plan).toEqual([
      { url: `${site}/near/${encodeURI('성수역')}`, type: 'destination' },
      { url: `${site}/wiki/a-KA-1`, type: 'lot' },
    ])
    const onlyNear = planInspection(urls, seen, { perType: 0, prefix: '/near/' })
    expect(Object.keys(onlyNear.byType)).toEqual(['destination'])
    expect(onlyNear.plan).toHaveLength(2)
  })

  it('색인 수는 노출된 수에 표본 비율을 곱한 나머지를 더해 추정한다', () => {
    const byType = {
      destination: { total: 100, withImpressions: 20, unseen: Array(80).fill('u') },
      hub: { total: 5, withImpressions: 5, unseen: [] },
      lot: { total: 10, withImpressions: 0, unseen: Array(10).fill('u') },
    }
    const results = [
      { type: 'destination', verdict: 'PASS' },
      { type: 'destination', verdict: 'NEUTRAL' },
      { type: 'destination', verdict: 'PASS' },
      { type: 'destination', verdict: 'NEUTRAL' },
      { type: 'destination', error: 'HTTP 500' },
    ]
    const out = estimate(byType, results)
    // 20 + (2/4) * 80 = 60. 오류 난 검사는 표본에서 뺀다.
    expect(out.destination).toMatchObject({
      sampled: 4,
      sampledIndexed: 2,
      estimatedIndexed: 60,
      estimatedRate: 60,
    })
    expect(out.hub).toMatchObject({ sampled: 0, estimatedIndexed: 5, estimatedRate: 100 })
    // 표본이 없고 노출도 없으면 추정하지 않는다.
    expect(out.lot).toMatchObject({ sampled: 0, estimatedIndexed: null, estimatedRate: null })
  })
})

describe('검색 성과 조회', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('노출이 있는 page만 urlKey로 모으고 올바른 기간으로 요청한다', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        rows: [
          { keys: ['https://easy-parking.xyz/near/%EA%B0%95%EB%82%A8%EC%97%AD'], impressions: 3 },
          { keys: ['https://easy-parking.xyz/wiki/all'], impressions: 0 },
        ],
      }),
    } as Response)
    vi.stubGlobal('fetch', fetchMock)
    const now = new Date('2026-12-21T00:00:00Z')
    const { seen, error } = await fetchSeenPages('t', 'sc-domain:easy-parking.xyz', 28, now)
    expect(error).toBeNull()
    expect([...seen]).toEqual(['https://easy-parking.xyz/near/강남역'])
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe(
      'https://www.googleapis.com/webmasters/v3/sites/sc-domain%3Aeasy-parking.xyz/searchAnalytics/query',
    )
    expect(JSON.parse(init.body)).toMatchObject({
      startDate: '2026-11-23',
      endDate: '2026-12-21',
      dimensions: ['page'],
    })
  })

  it('실패하면 빈 집합과 오류 문구를 돌려준다', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 403,
        json: async () => ({ error: { message: 'denied' } }),
      } as Response),
    )
    const { seen, error } = await fetchSeenPages('t', 'sc-domain:x')
    expect(seen.size).toBe(0)
    expect(error).toBe('HTTP 403 denied')
  })
})

describe('inspect 재시도', () => {
  afterEach(() => vi.unstubAllGlobals())

  const reply = (status: number, body: unknown) =>
    ({ ok: status < 400, status, json: async () => body }) as Response

  it('429는 다시 시도해서 성공하면 결과를 돌려준다', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(reply(429, { error: { message: 'quota' } }))
      .mockResolvedValueOnce(
        reply(200, { inspectionResult: { indexStatusResult: { verdict: 'PASS' } } }),
      )
    vi.stubGlobal('fetch', fetchMock)
    const result = await inspect('t', 'sc-domain:x', 'https://x/1', { delayMs: 1 })
    expect(result.verdict).toBe('PASS')
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('403 같은 영구 오류는 다시 시도하지 않고 오류로 기록한다', async () => {
    const fetchMock = vi.fn().mockResolvedValue(reply(403, { error: { message: 'no access' } }))
    vi.stubGlobal('fetch', fetchMock)
    const result = await inspect('t', 'sc-domain:x', 'https://x/1', { delayMs: 1 })
    expect(result).toEqual({ url: 'https://x/1', error: 'HTTP 403 no access' })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('계속 실패하면 정해진 횟수만 시도하고 오류로 기록한다', async () => {
    const fetchMock = vi.fn().mockResolvedValue(reply(500, {}))
    vi.stubGlobal('fetch', fetchMock)
    const result = await inspect('t', 'sc-domain:x', 'https://x/1', { tries: 3, delayMs: 1 })
    expect(result.error).toBe('HTTP 500')
    expect(fetchMock).toHaveBeenCalledTimes(3)
  })
})
