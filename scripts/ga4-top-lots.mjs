// GA4 Data API로 조회가 많은 주차장 상세페이지의 순위를 만든다.
// 저장소가 공개라서 GitHub Actions의 로그·이슈·요약은 누구나 볼 수 있다.
// 기본 실행은 순위만 저장하고, 조회 수를 비롯한 GA 숫자는 어디에도 쓰지 않는다.
// 숫자가 필요하면 내 PC에서 --detail로 실행한다. GitHub Actions에서는 --detail을 거부한다.
// 외부 의존성 없이 Node 22만 쓴다. 인증 정보는 환경변수로만 받고 출력하지 않는다.
//
// 사용법
//   node scripts/ga4-top-lots.mjs            순위만 GA4_OUT 파일에 저장
//   node scripts/ga4-top-lots.mjs --detail   순위별 조회 수, 월별 방문, 별점 요청 횟수를 내 화면에 출력
//
//   GA4_OAUTH_JSON    필수. scripts/gsc-oauth-token.mjs를 --ga4로 실행해 만든다.
//   GA4_PROPERTY_ID   기본 527471441 (쉬운주차장 GA4 속성)
//   GA4_DAYS          순위를 매길 기간. 기본 최근 90일 (어제까지)
//   GA4_TOP           순위에 넣을 주차장 수. 기본 30, 최대 100
//   GA4_SINCE         --detail의 월별 집계 시작일. 기본 2026-09-01
//   GA4_OUT           기본 ga4-top-lots.md
import { writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { refreshTokenParams, requestToken } from './gsc-index-status.mjs'

const API_URL = 'https://analyticsdata.googleapis.com/v1beta/properties'
const SITE_ORIGIN = 'https://easy-parking.xyz'
const PAGE_SIZE = 100000
const REVIEW_EVENTS = ['review_prompt_shown', 'review_prompt_rated']
export const DEFAULT_PROPERTY_ID = '527471441'

// 주차장 상세 경로에서 id와 이름을 꺼낸다. 목록·지역·후기 하위 페이지는 null이다.
// id 규칙은 src/lib/slug.ts의 parseIdFromSlug와 같아야 한다 (테스트에서 비교한다).
export function parseLotPath(path) {
  let slug
  try {
    slug = decodeURIComponent(String(path).split(/[?#]/)[0]).match(/^\/wiki\/([^/]+)\/?$/)?.[1]
  } catch {
    return null
  }
  const id = slug?.match(/(?:KA|NV|MODU|HP)-[\d_]+$/)?.[0] ?? slug?.match(/\d{3}-\d+-\d+$/)?.[0]
  if (!id) return null
  // GA 경로는 방문자가 꾸며 보낼 수 있다. 이슈에 링크·멘션·서식이 끼어들지 않게 글자를 제한한다.
  const name = slug
    .slice(0, -id.length)
    .replace(/[^\p{L}\p{N}().-]/gu, '')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
  return { id, name }
}

// 이름이 바뀌거나 인코딩이 달라 경로가 여러 개인 주차장은 id로 합친다.
// 이름은 조회가 가장 많은 경로의 것을 쓴다.
export function rankLots(rows, top = 30) {
  const lots = new Map()
  for (const { path, views } of rows) {
    const parsed = parseLotPath(path)
    if (!parsed) continue
    const lot = lots.get(parsed.id) ?? { ...parsed, views: 0, best: 0 }
    lot.views += views
    if (views > lot.best) {
      lot.best = views
      lot.name = parsed.name
    }
    lots.set(parsed.id, lot)
  }
  return [...lots.values()]
    .sort((a, b) => b.views - a.views || (a.id < b.id ? -1 : 1))
    .slice(0, top)
    .map(({ id, name, views }, i) => ({ rank: i + 1, id, name, views }))
}

const label = (lot) => lot.name.replaceAll('-', ' ').trim() || lot.id

// 공개되는 글이다. 순위, 이름, id, 링크 말고는 넣지 않는다.
export function toPublicMarkdown(lots, { days }) {
  const lines = lots.map((lot) => {
    const slug = encodeURIComponent(lot.name ? `${lot.name}-${lot.id}` : lot.id)
      .replaceAll('(', '%28')
      .replaceAll(')', '%29')
    return `| ${lot.rank} | [${label(lot)}](${SITE_ORIGIN}/wiki/${slug}) | \`${lot.id}\` |`
  })
  return [
    `최근 ${days}일(어제까지) 조회가 많은 순서입니다. 공개 저장소라서 조회 수는 적지 않습니다.`,
    '',
    '| 순위 | 주차장 | id |',
    '|---|---|---|',
    ...lines,
    '',
  ].join('\n')
}

export function lotReport(days) {
  return {
    dateRanges: [{ startDate: `${days}daysAgo`, endDate: 'yesterday' }],
    dimensions: [{ name: 'pagePath' }],
    metrics: [{ name: 'screenPageViews' }],
    dimensionFilter: {
      filter: {
        fieldName: 'pagePath',
        stringFilter: { matchType: 'BEGINS_WITH', value: '/wiki/' },
      },
    },
    orderBys: [{ metric: { metricName: 'screenPageViews' }, desc: true }],
  }
}

export function monthlyReport(since) {
  return {
    dateRanges: [{ startDate: since, endDate: 'yesterday' }],
    dimensions: [{ name: 'yearMonth' }],
    metrics: [{ name: 'sessions' }, { name: 'screenPageViews' }],
    orderBys: [{ dimension: { dimensionName: 'yearMonth' } }],
  }
}

export function reviewReport(since) {
  return {
    dateRanges: [{ startDate: since, endDate: 'yesterday' }],
    dimensions: [{ name: 'yearMonth' }, { name: 'eventName' }],
    metrics: [{ name: 'eventCount' }],
    dimensionFilter: {
      filter: { fieldName: 'eventName', inListFilter: { values: REVIEW_EVENTS } },
    },
  }
}

// 구글 오류 문장에는 프로젝트 번호 같은 값이 섞일 수 있어 그대로 옮기지 않고 할 일만 적는다.
export function explainError(status, body) {
  const reason = (body?.error?.details ?? []).find((d) => d.reason)?.reason
  const hints = {
    SERVICE_DISABLED:
      'Google Analytics Data API가 꺼져 있습니다. OAuth 클라이언트가 있는 프로젝트에서 켜세요.',
    ACCESS_TOKEN_SCOPE_INSUFFICIENT:
      'GA 읽기 권한이 없는 값입니다. gsc-oauth-token.mjs를 --ga4로 다시 실행하세요.',
  }
  const hint =
    hints[reason] ??
    (status === 403
      ? '동의한 구글 계정이 이 GA4 속성을 볼 수 있는지, 속성 번호가 맞는지 확인하세요.'
      : '')
  return `GA4 조회 실패 HTTP ${status} ${body?.error?.status ?? ''} ${hint}`.trim()
}

// 결과를 끝까지 넘겨 받아 행을 [차원 값들, 지표 값들]로 돌려준다.
export async function runReport(token, propertyId, report, fetchFn = fetch) {
  const rows = []
  let incomplete = false
  for (;;) {
    const res = await fetchFn(`${API_URL}/${propertyId}:runReport`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...report, limit: String(PAGE_SIZE), offset: String(rows.length) }),
    })
    const body = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(explainError(res.status, body))
    const page = body.rows ?? []
    for (const row of page) {
      rows.push([
        (row.dimensionValues ?? []).map((v) => v.value),
        (row.metricValues ?? []).map((v) => Number(v.value)),
      ])
    }
    const meta = body.metadata ?? {}
    if (meta.dataLossFromOtherRow || meta.samplingMetadatas?.length) incomplete = true
    if (page.length === 0 || rows.length >= (body.rowCount ?? 0)) return { rows, incomplete }
  }
}

export function readOptions(env, args) {
  const detail = args.includes('--detail')
  if (detail && (env.GITHUB_ACTIONS || env.CI)) {
    throw new Error('--detail은 숫자를 출력하므로 공개되는 CI에서는 실행하지 않습니다.')
  }
  const propertyId = env.GA4_PROPERTY_ID || DEFAULT_PROPERTY_ID
  if (!/^\d+$/.test(propertyId)) throw new Error('GA4_PROPERTY_ID는 숫자여야 합니다.')
  const number = (name, fallback, max) => {
    const value = Number(env[name] || fallback)
    if (!Number.isInteger(value) || value < 1 || value > max) {
      throw new Error(`${name}는 1부터 ${max} 사이의 정수여야 합니다.`)
    }
    return value
  }
  const since = env.GA4_SINCE || '2026-09-01'
  if (!/^\d{4}-\d{2}-\d{2}$/.test(since)) {
    throw new Error('GA4_SINCE는 2026-09-01처럼 적어야 합니다.')
  }
  return {
    detail,
    propertyId,
    since,
    days: number('GA4_DAYS', 90, 730),
    top: number('GA4_TOP', 30, 100),
    out: env.GA4_OUT || 'ga4-top-lots.md',
  }
}

export function readCredentials(env) {
  if (!env.GA4_OAUTH_JSON) {
    throw new Error(
      'GA4_OAUTH_JSON이 없습니다. gsc-oauth-token.mjs를 --ga4로 실행해 만든 값을 등록하세요.',
    )
  }
  let credentials
  try {
    credentials = JSON.parse(env.GA4_OAUTH_JSON)
  } catch {
    // JSON.parse의 오류 문장에는 입력값 일부가 들어가므로 그대로 내보내지 않는다.
    throw new Error('GA4_OAUTH_JSON이 올바른 JSON이 아닙니다. 값을 다시 복사해 등록하세요.')
  }
  return refreshTokenParams(credentials, 'GA4_OAUTH_JSON')
}

export function toDetailText(lots, monthly, reviews) {
  const events = {}
  for (const [[month, event], [count]] of reviews) {
    events[month] ??= {}
    events[month][event] = count
  }
  return [
    '조회가 많은 주차장 (순위, 조회 수, 이름, id)',
    ...lots.map((lot) => `${lot.rank}\t${lot.views}\t${label(lot)}\t${lot.id}`),
    '',
    '월별 방문 (월, 방문, 전체 조회 수, 별점 요청이 뜬 횟수, 별점을 남긴 횟수)',
    ...monthly.map(([[month], [sessions, views]]) =>
      [month, sessions, views, ...REVIEW_EVENTS.map((e) => events[month]?.[e] ?? 0)].join('\t'),
    ),
  ].join('\n')
}

async function main() {
  const options = readOptions(process.env, process.argv.slice(2))
  const token = await requestToken(readCredentials(process.env))
  const query = (report) => runReport(token, options.propertyId, report)

  const { rows, incomplete } = await query(lotReport(options.days))
  const lots = rankLots(
    rows.map(([[path], [views]]) => ({ path, views })),
    options.top,
  )
  if (lots.length === 0) {
    throw new Error('조회된 주차장 상세페이지가 없습니다. GA4 속성 번호와 기간을 확인하세요.')
  }
  const warning = 'GA가 일부를 묶거나 표본으로 계산해 순위가 정확하지 않을 수 있습니다.'
  if (incomplete) console.log(`주의: ${warning}`)

  if (options.detail) {
    const monthly = await query(monthlyReport(options.since))
    const reviews = await query(reviewReport(options.since))
    console.log(toDetailText(lots, monthly.rows, reviews.rows))
    return
  }
  const note = incomplete ? `\n${warning}\n` : ''
  writeFileSync(options.out, toPublicMarkdown(lots, options) + note)
  console.log(`순위를 ${options.out}에 저장했습니다.`)
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main().catch((error) => {
    console.error(error.message)
    process.exit(1)
  })
}
