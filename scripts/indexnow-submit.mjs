// IndexNow 프로토콜로 Bing·네이버 등 참여 검색엔진에 URL 추가/갱신을 알린다.
// Google은 IndexNow를 지원하지 않으므로 사이트맵과 GSC 점검(scripts/gsc-index-status.mjs)을 병행한다.
// 외부 의존성 없이 Node 22만 사용한다.
//
// 환경변수:
//   INDEXNOW_KEY             직접 지정할 키 (생략 시 public/의 32자리 hex .txt 파일 자동 탐색)
//   INDEXNOW_HOST            기본 easy-parking.xyz
//   SITEMAP_URL              기본 https://easy-parking.xyz/sitemap-pages.xml
//   INDEXNOW_ENDPOINTS       쉼표로 구분한 엔드포인트 목록. 기본 https://api.indexnow.org/indexnow
//   INDEXNOW_PATH_PREFIX     이 경로(디코딩 기준)로 시작하는 URL만 제출 (예: /guides/)
//   INDEXNOW_SINCE_DAYS      최근 N일 이내 lastmod URL만 제출. 0이면 전체
//   INDEXNOW_URLS            직접 지정할 URL 목록(줄바꿈 또는 쉼표 구분). 지정 시 사이트맵 미조회
//   INDEXNOW_DRY_RUN         1 또는 true(--dry-run)면 실제 전송 없이 대상 요약만 출력
//   INDEXNOW_SKIP_KEY_CHECK  1 또는 true면 전송 전 공개 키 파일 검증 생략
//   INDEXNOW_WAIT_KEY_SEC    공개 키 파일이 배포될 때까지 대기할 최대 초. 기본 0
//   INDEXNOW_OUT             결과 요약 JSON 저장 경로 (선택)
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

export const INDEXNOW_KEY_PATTERN = /^[a-zA-Z0-9-]{8,128}$/
export const DEFAULT_HOST = 'easy-parking.xyz'
export const DEFAULT_SITEMAP_URL = 'https://easy-parking.xyz/sitemap-pages.xml'
export const DEFAULT_ENDPOINT = 'https://api.indexnow.org/indexnow'
export const MAX_URLS_PER_BATCH = 10000

const HEX32_TXT_PATTERN = /^([a-f0-9]{32})\.txt$/i
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function isTruthy(value) {
  return value === '1' || value?.toLowerCase() === 'true'
}

// 환경변수 또는 public/<32자리-hex>.txt에서 IndexNow 키를 찾는다.
export function resolveIndexNowKey(env = process.env, publicDir = 'public') {
  const envKey = env.INDEXNOW_KEY?.trim()
  if (envKey) {
    if (!INDEXNOW_KEY_PATTERN.test(envKey)) {
      throw new Error('INDEXNOW_KEY 형식이 올바르지 않습니다 (영문/숫자/하이픈 8~128자).')
    }
    return { key: envKey, source: 'env', keyFile: `${envKey}.txt` }
  }

  let files = []
  try {
    files = readdirSync(publicDir)
  } catch {
    throw new Error(
      `IndexNow 키 파일을 찾을 수 없습니다. INDEXNOW_KEY를 설정하거나 ${publicDir}/<key>.txt 파일을 추가하세요.`,
    )
  }

  const matched = []
  for (const fileName of files) {
    const match = fileName.match(HEX32_TXT_PATTERN)
    if (!match) continue
    const stem = match[1]
    const content = readFileSync(join(publicDir, fileName), 'utf8').trim()
    if (content === stem) {
      matched.push({ key: stem, source: 'public', keyFile: fileName })
    }
  }

  if (matched.length === 0) {
    throw new Error(
      `${publicDir}/ 디렉터리에 파일명과 본문이 일치하는 32자리 hex IndexNow 키 파일이 없습니다.`,
    )
  }
  if (matched.length > 1) {
    throw new Error(
      `${publicDir}/ 디렉터리에 IndexNow 키 파일이 여러 개 있습니다: ${matched.map((m) => m.keyFile).join(', ')}`,
    )
  }
  return matched[0]
}

// 사이트맵 XML에서 <url> 블록의 <loc>, <lastmod>(YYYY-MM-DD)를 추출하고 중복 <loc>를 제거한다.
export function parseSitemapEntries(xml) {
  const seen = new Set()
  const entries = []
  const blocks = xml.matchAll(/<url\b[^>]*>([\s\S]*?)<\/url>/gi)

  for (const block of blocks) {
    const locMatch = block[1].match(/<loc>\s*([^<]+?)\s*<\/loc>/i)
    if (!locMatch) continue
    const loc = locMatch[1].replaceAll('&amp;', '&').trim()
    if (!loc || seen.has(loc)) continue
    seen.add(loc)

    const lastmodMatch = block[1].match(/<lastmod>\s*(\d{4}-\d{2}-\d{2})[^<]*<\/lastmod>/i)
    entries.push({ loc, lastmod: lastmodMatch ? lastmodMatch[1] : null })
  }

  return entries
}

// 줄바꿈 또는 쉼표로 구분된 URL 목록을 정규화한다. "/"로 시작하는 상대 경로는 host 기준으로 변환한다.
export function parseExplicitUrls(raw, host = DEFAULT_HOST) {
  if (!raw?.trim()) return []
  return raw
    .split(/[\r\n,]+/)
    .map((item) => item.trim())
    .filter(Boolean)
    .map((item) => (item.startsWith('/') ? `https://${host}${item}` : item))
}

function decodedPathname(urlObj) {
  try {
    return decodeURIComponent(urlObj.pathname)
  } catch {
    return urlObj.pathname
  }
}

// 동일 host의 http/https URL만 남기고 prefix/sinceDays 필터와 중복 제거를 적용한다.
export function filterSubmittableUrls(
  entries,
  { host = DEFAULT_HOST, sinceDays = 0, prefix = '', explicitUrls = [], now = new Date() } = {},
) {
  const cutoffDate =
    sinceDays > 0 ? new Date(now.getTime() - sinceDays * 86400000).toISOString().slice(0, 10) : null

  const candidates =
    explicitUrls.length > 0
      ? explicitUrls.map((loc) => ({ loc, lastmod: null }))
      : entries.filter((entry) => {
          if (cutoffDate && (!entry.lastmod || entry.lastmod < cutoffDate)) return false
          return true
        })

  const seen = new Set()
  const urls = []
  const skipped = []

  for (const candidate of candidates) {
    let parsed
    try {
      parsed = new URL(candidate.loc)
    } catch {
      skipped.push(candidate.loc)
      continue
    }

    if ((parsed.protocol !== 'https:' && parsed.protocol !== 'http:') || parsed.host !== host) {
      skipped.push(candidate.loc)
      continue
    }

    if (explicitUrls.length === 0 && prefix && !decodedPathname(parsed).startsWith(prefix)) {
      continue
    }

    const normalized = parsed.toString()
    if (seen.has(normalized)) continue
    seen.add(normalized)
    urls.push(normalized)
  }

  return { urls, skipped }
}

export function chunkUrls(urls, maxPerBatch = MAX_URLS_PER_BATCH) {
  const size = Math.max(1, maxPerBatch)
  const chunks = []
  for (let i = 0; i < urls.length; i += size) {
    chunks.push(urls.slice(i, i + size))
  }
  return chunks
}

export function parseEndpoints(raw) {
  if (!raw?.trim()) return [DEFAULT_ENDPOINT]
  const seen = new Set()
  const endpoints = []
  for (const item of raw.split(',')) {
    const endpoint = item.trim()
    if (!endpoint || seen.has(endpoint)) continue
    if (!/^https?:\/\//i.test(endpoint)) {
      throw new Error(`유효하지 않은 IndexNow 엔드포인트입니다: ${endpoint}`)
    }
    seen.add(endpoint)
    endpoints.push(endpoint)
  }
  return endpoints.length > 0 ? endpoints : [DEFAULT_ENDPOINT]
}

// 배포 직후 지연될 수 있으므로 waitSeconds 동안 공개 키 파일이 HTTP 200으로 노출되는지 확인한다.
export async function verifyKeyFile(
  keyLocation,
  key,
  { fetchImpl = fetch, waitSeconds = 0, intervalMs = 10000 } = {},
) {
  const deadline = Date.now() + Math.max(0, waitSeconds) * 1000
  let attempts = 0
  let lastReason = '응답 없음'

  for (;;) {
    attempts += 1
    try {
      const res = await fetchImpl(keyLocation, { redirect: 'follow' })
      if (res.ok) {
        const body = (await res.text()).trim()
        if (body === key) return { ok: true, attempts }
        lastReason = '키 파일 본문이 기대한 키와 일치하지 않음'
      } else {
        lastReason = `HTTP ${res.status}`
      }
    } catch (error) {
      lastReason = `네트워크 오류 ${error.message}`
    }

    const remaining = deadline - Date.now()
    if (remaining <= 0) {
      throw new Error(`IndexNow 키 파일 확인 실패 (${attempts}회 시도): ${lastReason}`)
    }
    await sleep(Math.min(intervalMs, remaining))
  }
}

// 단일 배치를 지정된 IndexNow 엔드포인트에 POST JSON으로 전송한다.
export async function submitBatch({
  endpoint,
  host,
  key,
  keyLocation,
  urlList,
  fetchImpl = fetch,
  tries = 3,
  delayMs = 2000,
}) {
  const payload = JSON.stringify({ host, key, keyLocation, urlList })
  let lastResult

  for (let attempt = 1; attempt <= tries; attempt += 1) {
    let retryable = false
    try {
      const res = await fetchImpl(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
        body: payload,
      })

      if (res.status === 200 || res.status === 202) {
        return { ok: true, status: res.status, endpoint, count: urlList.length }
      }

      const text = await res.text().catch(() => '')
      const reason = text.trim().slice(0, 200)
      lastResult = {
        ok: false,
        status: res.status,
        endpoint,
        count: urlList.length,
        error: reason ? `HTTP ${res.status} ${reason}` : `HTTP ${res.status}`,
      }
      retryable = res.status === 429 || res.status >= 500
    } catch (error) {
      lastResult = {
        ok: false,
        status: null,
        endpoint,
        count: urlList.length,
        error: `네트워크 오류 ${error.message}`,
      }
      retryable = true
    }

    if (!retryable || attempt >= tries) break
    await sleep(delayMs * attempt)
  }

  return lastResult
}

async function main() {
  const host = (process.env.INDEXNOW_HOST || DEFAULT_HOST).trim()
  const sitemapUrl = (process.env.SITEMAP_URL || DEFAULT_SITEMAP_URL).trim()
  const endpoints = parseEndpoints(process.env.INDEXNOW_ENDPOINTS)
  const prefix = process.env.INDEXNOW_PATH_PREFIX?.trim() || ''
  const sinceDays = Math.max(0, Number(process.env.INDEXNOW_SINCE_DAYS) || 0)
  const explicitUrls = parseExplicitUrls(process.env.INDEXNOW_URLS, host)
  const dryRun = isTruthy(process.env.INDEXNOW_DRY_RUN) || process.argv.includes('--dry-run')
  const skipKeyCheck = isTruthy(process.env.INDEXNOW_SKIP_KEY_CHECK)
  const waitKeySec = Math.max(0, Number(process.env.INDEXNOW_WAIT_KEY_SEC) || 0)
  const outPath = process.env.INDEXNOW_OUT?.trim() || ''

  const { key, source, keyFile } = resolveIndexNowKey(process.env)
  const keyLocation = `https://${host}/${keyFile}`
  const keyLocationMasked = source === 'env' ? `https://${host}/****.txt` : keyLocation

  let entries = []
  if (explicitUrls.length === 0) {
    const sitemapRes = await fetch(sitemapUrl)
    if (!sitemapRes.ok) throw new Error(`사이트맵 조회 실패 HTTP ${sitemapRes.status}`)
    entries = parseSitemapEntries(await sitemapRes.text())
  }

  const { urls, skipped } = filterSubmittableUrls(entries, {
    host,
    sinceDays,
    prefix,
    explicitUrls,
  })
  const batches = chunkUrls(urls)

  const writeReport = (report) => {
    if (outPath) {
      writeFileSync(outPath, `${JSON.stringify(report, null, 2)}\n`)
    }
  }

  if (urls.length === 0) {
    const report = {
      checkedAt: new Date().toISOString(),
      host,
      source,
      keyLocation: keyLocationMasked,
      dryRun,
      urlCount: 0,
      skippedCount: skipped.length,
      batchCount: 0,
      endpoints,
      submissions: [],
      ok: true,
    }
    writeReport(report)
    console.log('제출할 URL이 없습니다.')
    return
  }

  if (dryRun) {
    const report = {
      checkedAt: new Date().toISOString(),
      host,
      source,
      keyLocation: keyLocationMasked,
      dryRun: true,
      urlCount: urls.length,
      skippedCount: skipped.length,
      batchCount: batches.length,
      endpoints,
      sampleUrls: urls.slice(0, 5),
      submissions: [],
      ok: true,
    }
    writeReport(report)
    console.log(
      `[dry-run] 대상 ${urls.length}개 (${batches.length}개 배치, 제외 ${skipped.length}개), 키=${keyLocationMasked}, 엔드포인트=${endpoints.join(', ')}`,
    )
    console.log(`[dry-run] 샘플 URL: ${urls.slice(0, 5).join(', ')}`)
    return
  }

  if (!skipKeyCheck) {
    const check = await verifyKeyFile(keyLocation, key, { waitSeconds: waitKeySec })
    console.log(`키 파일 확인 완료 (${check.attempts}회 시도): ${keyLocationMasked}`)
  }

  const submissions = []
  for (const endpoint of endpoints) {
    for (const [index, urlList] of batches.entries()) {
      const result = await submitBatch({ endpoint, host, key, keyLocation, urlList })
      submissions.push({ batch: index + 1, ...result })
      if (result.ok) {
        console.log(
          `[성공] ${endpoint} 배치 ${index + 1}/${batches.length} (${result.count}개) HTTP ${result.status}`,
        )
      } else {
        console.error(
          `[실패] ${endpoint} 배치 ${index + 1}/${batches.length} (${result.count}개) ${result.error}`,
        )
      }
    }
  }

  const allOk = submissions.every((s) => s.ok)
  writeReport({
    checkedAt: new Date().toISOString(),
    host,
    source,
    keyLocation: keyLocationMasked,
    dryRun: false,
    urlCount: urls.length,
    skippedCount: skipped.length,
    batchCount: batches.length,
    endpoints,
    sampleUrls: urls.slice(0, 5),
    submissions,
    ok: allOk,
  })

  if (!allOk) {
    throw new Error('일부 IndexNow 제출이 실패했습니다.')
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main().catch((error) => {
    console.error(error.message)
    process.exit(1)
  })
}
