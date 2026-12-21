import { createVerify, generateKeyPairSync } from 'node:crypto'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  buildJwt,
  inspect,
  limitUrls,
  parseSitemapUrls,
  pickAuth,
  refreshTokenParams,
  runPool,
  summarize,
  toResult,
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

  it('limitUrls는 0이면 전부, 양수면 앞에서부터 자른다', () => {
    const urls = ['a', 'b', 'c']
    expect(limitUrls(urls, 0)).toEqual(urls)
    expect(limitUrls(urls, 2)).toEqual(['a', 'b'])
    expect(limitUrls(urls, 10)).toEqual(urls)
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
