import { createVerify, generateKeyPairSync } from 'node:crypto'
import { describe, expect, it } from 'vitest'
// @ts-expect-error 타입 선언 없는 .mjs 스크립트
import { buildJwt, parseSitemapUrls, summarize, toResult } from '../../scripts/gsc-index-status.mjs'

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
})
