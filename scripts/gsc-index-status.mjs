// Search Console API로 사이트맵 URL의 색인 비율을 유형별로 추정해 JSON으로 저장한다.
// 전부 검사하지 않는다. URL 검사 API는 하루 약 2,000회가 한도라서 아래 순서로 아낀다.
//   1. 검색 성과 API 한 번으로 최근 28일에 노출된 URL을 받는다. 노출된 URL은 색인된 것이다.
//   2. 노출이 없는 URL에서만 유형별 표본을 뽑아 URL 검사 API로 확인한다.
//   3. 유형별 색인 수 = 노출된 수 + 표본의 색인 비율 x 노출이 없는 수 (추정치)
// 표본은 주마다 시작 위치를 옮겨서, 몇 주에 걸쳐 전체를 훑는다.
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
//   GSC_SAMPLE_PER_TYPE       유형마다 검사할 표본 수. 기본 40, 0이면 전부 검사
//   GSC_PATH_PREFIX           이 경로로 시작하는 URL만 대상으로 한다 (예: /near/). 기본은 전체
//   GSC_SAMPLE_OFFSET         표본 시작 위치를 정하는 회차. 기본은 주 번호
import { createSign } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const TOKEN_URL = 'https://oauth2.googleapis.com/token'
const INSPECT_URL = 'https://searchconsole.googleapis.com/v1/urlInspection/index:inspect'
const ANALYTICS_URL = 'https://www.googleapis.com/webmasters/v3/sites'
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
    referringUrls: Array.isArray(s.referringUrls) ? s.referringUrls : [],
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

export function refreshTokenParams(credentials, name = 'GSC_OAUTH_JSON') {
  for (const key of ['client_id', 'client_secret', 'refresh_token']) {
    if (!credentials?.[key]) throw new Error(`${name}에 ${key}가 없습니다.`)
  }
  return {
    grant_type: 'refresh_token',
    client_id: credentials.client_id,
    client_secret: credentials.client_secret,
    refresh_token: credentials.refresh_token,
  }
}

export async function requestToken(params) {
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

// 사이트 구조에 맞춘 유형이다. 허브: 홈, 목록, 가이드 목록, 지역. 가이드: /guides/…, 목적지: /near/…, 주차장 상세: /wiki/…
export function classify(url) {
  const path = urlKey(url).replace(/^https?:\/\/[^/]+/, '') || '/'
  if (path === '/' || path === '/wiki/all' || path === '/near' || path === '/guides') return 'hub'
  if (/^\/wiki\/region\/[^/]+\/[^/]+/.test(path)) return 'district'
  if (path.startsWith('/wiki/region/')) return 'hub'
  if (path.startsWith('/guides/')) return 'guide'
  if (path.startsWith('/near/')) return 'destination'
  if (path.startsWith('/wiki/')) return 'lot'
  return 'other'
}

// 사이트맵 주소와 검색 성과의 page를 같은 모양으로 맞춘다. 퍼센트 인코딩과 끝 슬래시 차이를 없앤다.
export function urlKey(url) {
  try {
    const u = new URL(url)
    const path = decodeURIComponent(u.pathname).replace(/\/+$/, '')
    return `${u.origin}${path}`
  } catch {
    return url
  }
}

// offset 회차마다 시작 위치를 size만큼 옮겨 size개를 고른다. 끝에 닿으면 처음으로 돌아간다.
export function pickSample(items, size, offset = 0) {
  if (size <= 0 || size >= items.length) return [...items]
  const start = (((offset * size) % items.length) + items.length) % items.length
  return Array.from({ length: size }, (_, i) => items[(start + i) % items.length])
}

// 유형별로 노출된 URL을 빼고 표본을 고른다. seen은 urlKey로 만든 Set이다.
export function planInspection(urls, seen, { perType = 40, offset = 0, prefix = '' } = {}) {
  const byType = {}
  for (const url of urls) {
    if (
      prefix &&
      !urlKey(url)
        .replace(/^https?:\/\/[^/]+/, '')
        .startsWith(prefix)
    )
      continue
    const type = classify(url)
    byType[type] ??= { total: 0, withImpressions: 0, unseen: [] }
    byType[type].total += 1
    if (seen.has(urlKey(url))) byType[type].withImpressions += 1
    else byType[type].unseen.push(url)
  }
  const plan = []
  for (const [type, group] of Object.entries(byType)) {
    for (const url of pickSample(group.unseen, perType, offset)) plan.push({ url, type })
  }
  return { byType, plan }
}

// 유형별 추정치. 오류가 난 검사는 표본에서 뺀다. 표본이 없으면 노출된 수만 확정치로 둔다.
export function estimate(byType, results) {
  const out = {}
  for (const [type, group] of Object.entries(byType)) {
    const checked = results.filter((r) => r && r.type === type && !r.error)
    const sampledIndexed = checked.filter((r) => r.verdict === 'PASS').length
    const unseen = group.unseen.length
    const rate = checked.length > 0 ? sampledIndexed / checked.length : null
    const estimatedIndexed =
      rate === null && unseen > 0 ? null : Math.round(group.withImpressions + (rate ?? 0) * unseen)
    out[type] = {
      total: group.total,
      withImpressions: group.withImpressions,
      unseen,
      sampled: checked.length,
      sampledIndexed,
      estimatedIndexed,
      estimatedRate:
        estimatedIndexed === null ? null : Math.round((estimatedIndexed / group.total) * 100),
    }
  }
  return out
}

// 최근 days일에 노출이 잡힌 page의 Set(urlKey)을 돌려준다. 실패하면 오류 문구를 함께 돌려준다.
export async function fetchSeenPages(token, siteUrl, days = 28, now = new Date()) {
  const iso = (d) => d.toISOString().slice(0, 10)
  const startDate = iso(new Date(now.getTime() - days * 86400000))
  const seen = new Set()
  const rowLimit = 25000
  try {
    for (let startRow = 0; startRow < rowLimit * 4; startRow += rowLimit) {
      const res = await fetch(
        `${ANALYTICS_URL}/${encodeURIComponent(siteUrl)}/searchAnalytics/query`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            startDate,
            endDate: iso(now),
            dimensions: ['page'],
            rowLimit,
            startRow,
          }),
        },
      )
      const body = await res.json().catch(() => ({}))
      if (!res.ok) return { seen, error: `HTTP ${res.status} ${body?.error?.message ?? ''}`.trim() }
      const rows = body.rows ?? []
      for (const row of rows) if (row.impressions > 0) seen.add(urlKey(row.keys[0]))
      if (rows.length < rowLimit) break
    }
    return { seen, error: null }
  } catch (error) {
    return { seen, error: `네트워크 오류 ${error.message}` }
  }
}

async function main() {
  const auth = pickAuth(process.env)
  const siteUrl = process.env.GSC_SITE_URL || 'sc-domain:easy-parking.xyz'
  const sitemapUrl = process.env.SITEMAP_URL || 'https://easy-parking.xyz/sitemap-pages.xml'
  const out = process.env.GSC_OUT || 'gsc-index-status.json'
  const rawPerType = process.env.GSC_SAMPLE_PER_TYPE
  const perType =
    rawPerType === undefined || rawPerType === '' ? 40 : Math.max(0, Number(rawPerType) || 0)
  const prefix = process.env.GSC_PATH_PREFIX || ''
  const week = Math.floor(Date.now() / (7 * 86400000))
  const offset = Number(process.env.GSC_SAMPLE_OFFSET) || week
  const concurrency = Math.max(1, Number(process.env.GSC_CONCURRENCY) || 5)

  const sitemapRes = await fetch(sitemapUrl)
  if (!sitemapRes.ok) throw new Error(`사이트맵 조회 실패 HTTP ${sitemapRes.status}`)
  const allUrls = parseSitemapUrls(await sitemapRes.text())
  if (allUrls.length === 0) throw new Error('사이트맵에서 URL을 찾지 못했습니다.')

  const token = await getAccessToken(auth)
  const performance = await fetchSeenPages(token, siteUrl)
  if (performance.error)
    console.log(`검색 성과 조회 실패: ${performance.error} (표본만으로 추정합니다)`)
  const { byType, plan } = planInspection(allUrls, performance.seen, { perType, offset, prefix })
  console.log(
    `사이트맵 ${allUrls.length}개, 노출된 page ${performance.seen.size}개. 표본 ${plan.length}개를 ${concurrency}개씩 동시에 검사합니다.`,
  )

  const startedAt = Date.now()
  const write = (results, partial) => {
    const done = results.filter(Boolean)
    const report = {
      checkedAt: new Date().toISOString(),
      siteUrl,
      sitemapUrl,
      sitemapTotal: allUrls.length,
      partial,
      sample: { perType, offset, prefix },
      performanceError: performance.error,
      byType: estimate(byType, done),
      summary: summarize(done),
      results: done,
    }
    writeFileSync(out, `${JSON.stringify(report, null, 2)}\n`)
    return report
  }

  // 25개마다 진행 상황을 출력하고 중간 결과를 저장한다. 시간 초과로 끊겨도 그때까지의 결과가 남는다.
  const results = await runPool(
    plan,
    concurrency,
    async ({ url, type }) => ({ ...(await inspect(token, siteUrl, url)), type }),
    (done, rs) => {
      if (done % 25 === 0 && done !== plan.length) {
        console.log(
          `진행 ${done}/${plan.length} (${Math.round((Date.now() - startedAt) / 1000)}초)`,
        )
        write(rs, true)
      }
    },
  )

  const report = write(results, false)
  console.log(`완료 ${plan.length}개 (${Math.round((Date.now() - startedAt) / 1000)}초)`)
  console.log(JSON.stringify(report.byType))
  if (plan.length > 0 && report.summary.errors === results.length) {
    throw new Error('모든 URL 검사가 실패했습니다. 권한과 API 사용 설정을 확인하세요.')
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main().catch((error) => {
    console.error(error.message)
    process.exit(1)
  })
}
