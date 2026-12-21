// Search Console URL 검사 API로 사이트맵 URL의 색인 상태를 읽어 JSON으로 저장한다.
// 외부 의존성 없이 Node 22만 쓴다. 인증 정보는 환경변수로만 받고 출력하지 않는다.
// 인증은 아래 셋 중 하나가 있으면 되고, 여러 개가 있으면 위에서부터 쓴다.
//
//   GSC_ACCESS_TOKEN          이미 발급된 액세스 토큰
//   GSC_OAUTH_JSON            속성 소유자 계정의 OAuth 정보 JSON (client_id, client_secret, refresh_token).
//                             scripts/gsc-oauth-token.mjs로 만든다.
//   GSC_SERVICE_ACCOUNT_JSON  서비스 계정 키 JSON 전체. 그 계정이 속성 사용자로 추가돼 있어야 한다.
//   GSC_SITE_URL              기본 sc-domain:easy-parking.xyz
//   SITEMAP_URL               기본 https://easy-parking.xyz/sitemap-pages.xml
//   GSC_OUT                   기본 gsc-index-status.json
//   GSC_CONCURRENCY           동시에 검사할 URL 수. 기본 5 (API 한도는 분당 약 600회)
//   GSC_MAX_URLS              앞에서부터 이 개수만 검사한다. 기본은 전체
import { createSign } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const TOKEN_URL = 'https://oauth2.googleapis.com/token'
const INSPECT_URL = 'https://searchconsole.googleapis.com/v1/urlInspection/index:inspect'
const SCOPE = 'https://www.googleapis.com/auth/webmasters.readonly'

const b64url = (input) => Buffer.from(input).toString('base64url')

export function buildJwt(account, now = Math.floor(Date.now() / 1000)) {
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))
  const claim = b64url(
    JSON.stringify({
      iss: account.client_email,
      scope: SCOPE,
      aud: TOKEN_URL,
      iat: now,
      exp: now + 3600,
    }),
  )
  const signature = createSign('RSA-SHA256')
    .update(`${header}.${claim}`)
    .sign(account.private_key, 'base64url')
  return `${header}.${claim}.${signature}`
}

export function parseSitemapUrls(xml) {
  const urls = [...xml.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/g)].map((m) =>
    m[1].replaceAll('&amp;', '&'),
  )
  return [...new Set(urls)]
}

export function toResult(url, body) {
  const s = body?.inspectionResult?.indexStatusResult ?? {}
  return {
    url,
    verdict: s.verdict ?? null,
    coverageState: s.coverageState ?? null,
    indexingState: s.indexingState ?? null,
    robotsTxtState: s.robotsTxtState ?? null,
    pageFetchState: s.pageFetchState ?? null,
    lastCrawlTime: s.lastCrawlTime ?? null,
    crawledAs: s.crawledAs ?? null,
    googleCanonical: s.googleCanonical ?? null,
    userCanonical: s.userCanonical ?? null,
    sitemap: s.sitemap ?? null,
  }
}

export function summarize(results) {
  const byCoverageState = {}
  let indexed = 0
  let errors = 0
  for (const r of results) {
    if (r.error) {
      errors += 1
      continue
    }
    if (r.verdict === 'PASS') indexed += 1
    const key = r.coverageState ?? '(상태 없음)'
    byCoverageState[key] = (byCoverageState[key] ?? 0) + 1
  }
  return { total: results.length, indexed, errors, byCoverageState }
}

// 환경변수에서 쓸 인증 방식을 고른다. 값이 비어 있으면 없는 것으로 본다.
export function pickAuth(env) {
  if (env.GSC_ACCESS_TOKEN) return { kind: 'token', token: env.GSC_ACCESS_TOKEN }
  if (env.GSC_OAUTH_JSON) return { kind: 'oauth', credentials: JSON.parse(env.GSC_OAUTH_JSON) }
  if (env.GSC_SERVICE_ACCOUNT_JSON) {
    return { kind: 'serviceAccount', account: JSON.parse(env.GSC_SERVICE_ACCOUNT_JSON) }
  }
  throw new Error(
    'GSC_ACCESS_TOKEN, GSC_OAUTH_JSON, GSC_SERVICE_ACCOUNT_JSON 중 하나가 필요합니다.',
  )
}

export function refreshTokenParams(credentials) {
  for (const key of ['client_id', 'client_secret', 'refresh_token']) {
    if (!credentials?.[key]) throw new Error(`GSC_OAUTH_JSON에 ${key}가 없습니다.`)
  }
  return {
    grant_type: 'refresh_token',
    client_id: credentials.client_id,
    client_secret: credentials.client_secret,
    refresh_token: credentials.refresh_token,
  }
}

async function requestToken(params) {
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(params),
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok || !body.access_token) {
    throw new Error(
      `토큰 발급 실패 HTTP ${res.status} ${body.error ?? ''} ${body.error_description ?? ''}`,
    )
  }
  return body.access_token
}

async function getAccessToken(auth) {
  if (auth.kind === 'token') return auth.token
  if (auth.kind === 'oauth') return requestToken(refreshTokenParams(auth.credentials))
  return requestToken({
    grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
    assertion: buildJwt(auth.account),
  })
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function inspectOnce(token, siteUrl, url) {
  const res = await fetch(INSPECT_URL, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ inspectionUrl: url, siteUrl, languageCode: 'ko-KR' }),
  })
  const body = await res.json().catch(() => ({}))
  if (res.ok) return { result: toResult(url, body) }
  return {
    result: { url, error: `HTTP ${res.status} ${body?.error?.message ?? ''}`.trim() },
    retryable: res.status === 429 || res.status >= 500,
  }
}

// 한도 초과(429)나 서버 오류(5xx)는 잠시 쉬었다가 최대 3번 다시 시도한다.
export async function inspect(token, siteUrl, url, { tries = 3, delayMs = 2000 } = {}) {
  let last
  for (let attempt = 1; attempt <= tries; attempt += 1) {
    try {
      last = await inspectOnce(token, siteUrl, url)
    } catch (error) {
      last = { result: { url, error: `네트워크 오류 ${error.message}` }, retryable: true }
    }
    if (!last.retryable) break
    if (attempt < tries) await sleep(delayMs * attempt)
  }
  return last.result
}

// items를 concurrency개씩 동시에 처리하고, 결과는 items와 같은 순서로 돌려준다.
export async function runPool(items, concurrency, worker, onDone = () => {}) {
  const results = new Array(items.length)
  let next = 0
  let done = 0
  async function lane() {
    for (;;) {
      const i = next
      next += 1
      if (i >= items.length) return
      results[i] = await worker(items[i], i)
      done += 1
      onDone(done, results)
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, lane))
  return results
}

export function limitUrls(urls, max) {
  return max > 0 ? urls.slice(0, max) : urls
}

async function main() {
  const auth = pickAuth(process.env)
  const siteUrl = process.env.GSC_SITE_URL || 'sc-domain:easy-parking.xyz'
  const sitemapUrl = process.env.SITEMAP_URL || 'https://easy-parking.xyz/sitemap-pages.xml'
  const out = process.env.GSC_OUT || 'gsc-index-status.json'

  const sitemapRes = await fetch(sitemapUrl)
  if (!sitemapRes.ok) throw new Error(`사이트맵 조회 실패 HTTP ${sitemapRes.status}`)
  const allUrls = parseSitemapUrls(await sitemapRes.text())
  if (allUrls.length === 0) throw new Error('사이트맵에서 URL을 찾지 못했습니다.')
  const urls = limitUrls(allUrls, Number(process.env.GSC_MAX_URLS) || 0)
  const concurrency = Math.max(1, Number(process.env.GSC_CONCURRENCY) || 5)
  console.log(
    `사이트맵 ${allUrls.length}개 중 ${urls.length}개를 ${concurrency}개씩 동시에 검사합니다.`,
  )

  const token = await getAccessToken(auth)
  const startedAt = Date.now()
  const write = (results, partial) => {
    const done = results.filter(Boolean)
    const report = {
      checkedAt: new Date().toISOString(),
      siteUrl,
      sitemapUrl,
      sitemapTotal: allUrls.length,
      partial,
      summary: summarize(done),
      results: done,
    }
    writeFileSync(out, `${JSON.stringify(report, null, 2)}\n`)
    return report
  }

  // 25개마다 진행 상황을 출력하고 중간 결과를 저장한다. 시간 초과로 끊겨도 그때까지의 결과가 남는다.
  const results = await runPool(
    urls,
    concurrency,
    (url) => inspect(token, siteUrl, url),
    (done, rs) => {
      if (done % 25 === 0 && done !== urls.length) {
        console.log(
          `진행 ${done}/${urls.length} (${Math.round((Date.now() - startedAt) / 1000)}초)`,
        )
        write(rs, true)
      }
    },
  )

  const report = write(results, false)
  console.log(`완료 ${urls.length}개 (${Math.round((Date.now() - startedAt) / 1000)}초)`)
  console.log(JSON.stringify(report.summary))
  if (report.summary.errors === results.length) {
    throw new Error('모든 URL 검사가 실패했습니다. 권한과 API 사용 설정을 확인하세요.')
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main().catch((error) => {
    console.error(error.message)
    process.exit(1)
  })
}
