// 구글 API용 OAuth 정보를 한 번 발급받는 로컬 스크립트다. CI에서는 실행하지 않는다.
// 읽기 전용 권한에 동의하면 저장소 시크릿에 넣을 값을 만든다. 권한마다 시크릿이 따로다.
//   기본    Search Console 읽기 → GSC_OAUTH_JSON (색인 점검)
//   --ga4   Google Analytics 읽기 → GA4_OAUTH_JSON (방문 많은 주차장 순위)
// 외부 의존성 없이 Node 22만 쓴다. 만든 값은 클립보드로만 보내고 화면에는 출력하지 않는다.
//
// 사용법
//   node scripts/gsc-oauth-token.mjs <OAuth 클라이언트 JSON 경로> [--ga4] [--print]
//
//   - JSON은 구글 클라우드에서 "데스크톱 앱" 유형 OAuth 클라이언트를 만들고 내려받은 파일이다.
//   - OAuth 동의 화면이 "테스트" 상태면 토큰이 7일 뒤 만료된다. "프로덕션"으로 게시한 뒤 실행한다.
//   - --print를 붙이면 클립보드 대신 화면에 출력한다. 클립보드를 쓸 수 없는 환경에서만 쓴다.
//
//   GSC_SITE_URL  기본 sc-domain:easy-parking.xyz (동의한 계정이 이 속성을 볼 수 있는지 확인하는 데만 쓴다)
//   GA4_PROPERTY_ID  기본 527471441 (--ga4에서 같은 용도로 쓴다)
import { spawn } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { pathToFileURL } from 'node:url'
import { DEFAULT_PROPERTY_ID, explainError } from './ga4-top-lots.mjs'

const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth'
const TOKEN_URL = 'https://oauth2.googleapis.com/token'
const SITES_URL = 'https://www.googleapis.com/webmasters/v3/sites'
const GA4_URL = 'https://analyticsdata.googleapis.com/v1beta/properties'
const WAIT_MS = 5 * 60 * 1000

export const TARGETS = {
  gsc: {
    scope: 'https://www.googleapis.com/auth/webmasters.readonly',
    secret: 'GSC_OAUTH_JSON',
    label: 'Search Console',
    account: 'Search Console 속성 소유자 계정',
  },
  ga4: {
    scope: 'https://www.googleapis.com/auth/analytics.readonly',
    secret: 'GA4_OAUTH_JSON',
    label: 'Google Analytics',
    account: '쉬운주차장 GA4를 볼 수 있는 구글 계정',
  },
}

export function readClient(json) {
  const client = JSON.parse(json).installed
  if (!client?.client_id || !client?.client_secret) {
    throw new Error(
      '"데스크톱 앱" 유형 OAuth 클라이언트 JSON이 아닙니다. installed.client_id와 client_secret이 있어야 합니다.',
    )
  }
  return { client_id: client.client_id, client_secret: client.client_secret }
}

export function buildAuthUrl({
  clientId,
  redirectUri,
  state,
  challenge,
  scope = TARGETS.gsc.scope,
}) {
  const url = new URL(AUTH_URL)
  url.search = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope,
    access_type: 'offline',
    prompt: 'consent',
    state,
    code_challenge: challenge,
    code_challenge_method: 'S256',
  }).toString()
  return url.toString()
}

export function buildSecret(client, refreshToken) {
  return JSON.stringify({
    type: 'authorized_user',
    client_id: client.client_id,
    client_secret: client.client_secret,
    refresh_token: refreshToken,
  })
}

function openBrowser(url) {
  const [command, args] =
    process.platform === 'win32'
      ? ['rundll32', ['url.dll,FileProtocolHandler', url]]
      : process.platform === 'darwin'
        ? ['open', [url]]
        : ['xdg-open', [url]]
  try {
    spawn(command, args, { stdio: 'ignore', detached: true })
      .on('error', () => {})
      .unref()
  } catch {
    // 브라우저를 못 열어도 주소를 직접 열면 된다.
  }
}

function copyToClipboard(text) {
  const [command, args] =
    process.platform === 'win32'
      ? ['clip', []]
      : process.platform === 'darwin'
        ? ['pbcopy', []]
        : ['xclip', ['-selection', 'clipboard']]
  return new Promise((resolve) => {
    try {
      const child = spawn(command, args, { stdio: ['pipe', 'ignore', 'ignore'] })
      child.on('error', () => resolve(false))
      child.on('close', (code) => resolve(code === 0))
      child.stdin.on('error', () => resolve(false))
      child.stdin.end(text)
    } catch {
      resolve(false)
    }
  })
}

// 127.0.0.1의 빈 포트에서 구글이 돌려보내는 인증 코드를 한 번 받는다.
function waitForCode(state) {
  let settle
  const result = new Promise((resolve, reject) => {
    settle = { resolve, reject }
  })
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1')
    if (!url.searchParams.has('state') && !url.searchParams.has('error')) {
      res.writeHead(404).end()
      return
    }
    const fail = (message) => {
      res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' }).end(message)
      settle.reject(new Error(message))
    }
    if (url.searchParams.get('state') !== state) return fail('state 값이 맞지 않습니다. 다시 실행하세요.')
    if (url.searchParams.has('error')) {
      return fail(`동의가 완료되지 않았습니다: ${url.searchParams.get('error')}`)
    }
    const code = url.searchParams.get('code')
    if (!code) return fail('인증 코드가 없습니다. 다시 실행하세요.')
    res
      .writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' })
      .end('동의가 끝났습니다. 이 창을 닫고 터미널로 돌아가세요.')
    settle.resolve(code)
  })
  const timer = setTimeout(
    () => settle.reject(new Error('5분 안에 동의가 끝나지 않았습니다. 다시 실행하세요.')),
    WAIT_MS,
  )
  const close = () => {
    clearTimeout(timer)
    server.close()
    server.closeAllConnections()
  }
  const listening = new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => resolve(server.address().port))
  })
  return { listening, result, close }
}

async function exchangeCode({ client, code, verifier, redirectUri, target }) {
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      client_id: client.client_id,
      client_secret: client.client_secret,
      code,
      code_verifier: verifier,
      redirect_uri: redirectUri,
    }),
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) {
    const detail = `${body.error ?? ''} ${body.error_description ?? ''}`.trim()
    throw new Error(`토큰 교환 실패 HTTP ${res.status} ${detail}`)
  }
  if (!body.refresh_token) {
    throw new Error('리프레시 토큰을 받지 못했습니다. 다시 실행하세요.')
  }
  if (!String(body.scope ?? '').split(' ').includes(target.scope)) {
    throw new Error(
      `${target.label} 읽기 권한에 동의하지 않았습니다. 동의 화면에서 권한을 체크하고 다시 실행하세요.`,
    )
  }
  return body
}

// 동의한 계정이 점검 대상 속성을 볼 수 있는지 확인한다. 실패해도 발급은 계속한다.
async function describeAccess(accessToken, siteUrl) {
  try {
    const res = await fetch(SITES_URL, { headers: { Authorization: `Bearer ${accessToken}` } })
    const body = await res.json().catch(() => ({}))
    if (!res.ok) return `속성 목록을 확인하지 못했습니다 (HTTP ${res.status} ${body?.error?.message ?? ''}).`
    const site = (body.siteEntry ?? []).find((entry) => entry.siteUrl === siteUrl)
    if (!site) {
      return `주의: 동의한 계정에 ${siteUrl} 속성이 없습니다. 속성 소유자 계정으로 다시 동의하세요.`
    }
    return `확인: 동의한 계정이 ${siteUrl} 속성을 볼 수 있습니다 (권한 ${site.permissionLevel}).`
  } catch (error) {
    return `속성 목록을 확인하지 못했습니다 (${error.message}).`
  }
}

// GA4 속성 정보를 한 번 읽어 API 사용 설정과 속성 접근 권한을 확인한다. 방문 숫자는 읽지 않는다.
async function describeGa4Access(accessToken, propertyId) {
  try {
    const res = await fetch(`${GA4_URL}/${propertyId}/metadata`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    })
    if (res.ok) return `확인: 동의한 계정이 GA4 속성 ${propertyId}를 볼 수 있습니다.`
    return `주의: ${explainError(res.status, await res.json().catch(() => ({})))}`
  } catch (error) {
    return `GA4 속성을 확인하지 못했습니다 (${error.message}).`
  }
}

async function main() {
  const args = process.argv.slice(2)
  const print = args.includes('--print')
  const target = args.includes('--ga4') ? TARGETS.ga4 : TARGETS.gsc
  const path = args.find((arg) => !arg.startsWith('--'))
  if (!path) {
    throw new Error(
      '사용법: node scripts/gsc-oauth-token.mjs <OAuth 클라이언트 JSON 경로> [--ga4] [--print]',
    )
  }
  const client = readClient(readFileSync(path, 'utf8'))
  const siteUrl = process.env.GSC_SITE_URL || 'sc-domain:easy-parking.xyz'

  const verifier = randomBytes(48).toString('base64url')
  const challenge = createHash('sha256').update(verifier).digest('base64url')
  const state = randomBytes(16).toString('base64url')

  const receiver = waitForCode(state)
  try {
    const redirectUri = `http://127.0.0.1:${await receiver.listening}`
    const authUrl = buildAuthUrl({
      clientId: client.client_id,
      redirectUri,
      state,
      challenge,
      scope: target.scope,
    })
    console.log(`브라우저에서 ${target.account}으로 동의하세요.`)
    console.log('브라우저가 열리지 않으면 아래 주소를 직접 여세요.\n')
    console.log(`${authUrl}\n`)
    openBrowser(authUrl)

    const code = await receiver.result
    const token = await exchangeCode({ client, code, verifier, redirectUri, target })
    console.log(
      target === TARGETS.ga4
        ? await describeGa4Access(
            token.access_token,
            process.env.GA4_PROPERTY_ID || DEFAULT_PROPERTY_ID,
          )
        : await describeAccess(token.access_token, siteUrl),
    )

    const secret = buildSecret(client, token.refresh_token)
    if (!print && (await copyToClipboard(secret))) {
      console.log(
        `${target.secret} 값을 클립보드에 복사했습니다. 시크릿 값 칸에 붙여넣으세요.`,
      )
      console.log('등록이 끝나면 클립보드를 비우고 OAuth 클라이언트 JSON 파일을 지우세요.')
      return
    }
    if (!print) console.log('클립보드에 복사하지 못해 화면에 출력합니다.')
    console.log(`아래 한 줄이 ${target.secret} 값입니다. 비밀 값이니 다른 곳에 남기지 마세요.\n`)
    console.log(secret)
  } finally {
    receiver.close()
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main().catch((error) => {
    console.error(error.message)
    process.exit(1)
  })
}
