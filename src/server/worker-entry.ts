import { createStartHandler, defaultRenderHandler } from '@tanstack/react-start/server'
import { NodeHtmlMarkdown } from 'node-html-markdown'
import { CF_ACCOUNT_ID, CF_DATABASE_ID } from '@/db'
import { createD1Binding } from '@/db/d1-proxy'
import { redirectLegacyMap } from './legacy-map'
import { processScoreRecomputeMessages, type ScoreRecomputeMessage } from './queues/score-recompute'

interface Env {
  DB: D1Database
  D1_PROXY_TOKEN?: string
  INDEXNOW_KEY?: string
}

function resolveD1(env: Env): D1Database {
  if (env.D1_PROXY_TOKEN) {
    return createD1Binding(env.D1_PROXY_TOKEN, CF_ACCOUNT_ID, CF_DATABASE_ID)
  }
  return env.DB
}

const startHandler = createStartHandler(defaultRenderHandler)

const API_CATALOG_PROFILE = 'https://www.rfc-editor.org/info/rfc9727'
const MARKDOWN_CONTENT_TYPE = 'text/markdown; charset=utf-8'

const HOMEPAGE_DISCOVERY_LINKS = [
  `</.well-known/api-catalog>; rel="api-catalog"; type="application/linkset+json"; profile="${API_CATALOG_PROFILE}"`,
  '</docs/api>; rel="service-doc"; type="text/html"',
]

function buildDiscoveryResponse(
  body: BodyInit | null,
  contentType: string,
  extraHeaders?: HeadersInit,
) {
  return new Response(body, {
    headers: {
      'Content-Type': contentType,
      ...extraHeaders,
    },
  })
}

function buildApiCatalogDocument(request: Request) {
  const apiCatalogUrl = new URL('/.well-known/api-catalog', request.url).toString()
  const apiDiscoveryUrl = new URL('/api/discovery', request.url).toString()
  const apiDocsUrl = new URL('/docs/api', request.url).toString()

  return {
    linkset: [
      {
        anchor: apiCatalogUrl,
        item: [
          {
            href: apiDiscoveryUrl,
            type: 'application/json',
          },
        ],
        'service-doc': [
          {
            href: apiDocsUrl,
            type: 'text/html',
          },
        ],
      },
    ],
  }
}

function buildApiDocsHtml(request: Request) {
  const origin = new URL(request.url).origin

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>easy-parking.xyz API docs</title>
  </head>
  <body>
    <main>
      <h1>easy-parking.xyz API docs</h1>
      <p>This site exposes lightweight machine-readable discovery metadata for agents.</p>
      <ul>
        <li><code>GET ${origin}/.well-known/api-catalog</code> returns the RFC 9727 API catalog in <code>application/linkset+json</code>.</li>
        <li><code>GET ${origin}/api/discovery</code> returns a compact JSON document describing the currently advertised public API surface.</li>
        <li><code>/api/auth/*</code> is reserved for Better Auth handlers used by the web application.</li>
      </ul>
    </main>
  </body>
</html>`
}

function buildApiDiscoveryDocument(request: Request) {
  const origin = new URL(request.url).origin

  return {
    service: {
      name: 'easy-parking.xyz',
      description: 'Nationwide parking directory and related service discovery metadata.',
    },
    docs: `${origin}/docs/api`,
    apiCatalog: `${origin}/.well-known/api-catalog`,
    endpoints: [
      {
        path: '/api/discovery',
        methods: ['GET', 'HEAD'],
        contentType: 'application/json',
        description: 'Machine-readable service discovery document for agents and integrations.',
      },
      {
        path: '/api/auth/*',
        methods: ['GET', 'POST'],
        description: 'Authentication endpoints used by the first-party web app.',
      },
    ],
  }
}

function requestAcceptsMarkdown(request: Request) {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return false
  }

  const accept = request.headers.get('Accept')?.toLowerCase() ?? ''
  return accept.includes('text/markdown')
}

function appendVaryHeader(headers: Headers, value: string) {
  const existing = headers.get('Vary')
  if (!existing) {
    headers.set('Vary', value)
    return
  }

  const values = existing
    .split(',')
    .map((part) => part.trim().toLowerCase())
    .filter(Boolean)

  if (!values.includes(value.toLowerCase())) {
    headers.set('Vary', `${existing}, ${value}`)
  }
}

function estimateMarkdownTokens(markdown: string) {
  return Math.max(1, Math.ceil(markdown.length / 4))
}

async function convertHtmlResponseToMarkdown(response: Response) {
  const html = await response.text()
  const markdown = NodeHtmlMarkdown.translate(html)
  const headers = new Headers(response.headers)

  headers.set('Content-Type', MARKDOWN_CONTENT_TYPE)
  headers.set('x-markdown-tokens', String(estimateMarkdownTokens(markdown)))
  headers.delete('Content-Length')
  appendVaryHeader(headers, 'Accept')

  return new Response(markdown, {
    status: response.status,
    statusText: response.statusText,
    headers,
  })
}

export async function withMarkdownNegotiation(request: Request, response: Response) {
  const contentType = response.headers.get('Content-Type')?.toLowerCase() ?? ''

  if (!contentType.startsWith('text/html')) {
    return response
  }

  const headers = new Headers(response.headers)
  appendVaryHeader(headers, 'Accept')

  if (!requestAcceptsMarkdown(request)) {
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    })
  }

  if (request.method === 'HEAD') {
    headers.set('Content-Type', MARKDOWN_CONTENT_TYPE)
    headers.delete('Content-Length')
    return new Response(null, {
      status: response.status,
      statusText: response.statusText,
      headers,
    })
  }

  return convertHtmlResponseToMarkdown(
    new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    }),
  )
}

export function withHomepageDiscoveryHeaders(request: Request, response: Response) {
  if (new URL(request.url).pathname !== '/') {
    return response
  }

  const headers = new Headers(response.headers)
  for (const linkValue of HOMEPAGE_DISCOVERY_LINKS) {
    headers.append('Link', linkValue)
  }

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  })
}

export default {
  async fetch(request: Request, env: Env, _ctx: ExecutionContext) {
    const url = new URL(request.url)
    const legacyMap = await redirectLegacyMap(request, url, env.DB)
    if (legacyMap) return legacyMap

    // Sitemap: TanStack Start 서버 핸들러가 Content-Type을 text/html로 덮어쓰거나
    // 동적 라우트($id)가 404를 반환하는 문제 우회 — worker-entry에서 직접 처리
    if (url.pathname.match(/^\/sitemap(-\w+)?\.xml$/) || url.pathname.startsWith('/sitemap/')) {
      const { handleSitemap } = await import('./sitemap-handler')
      return handleSitemap(url.pathname, request.method, env.DB)
    }

    if (url.pathname.startsWith('/api/og/')) {
      const { handleOgImage } = await import('./og-handler')
      return handleOgImage(url.pathname, request.method, resolveD1(env), _ctx)
    }

    if (url.pathname === '/.well-known/api-catalog') {
      const body =
        request.method === 'HEAD' ? null : JSON.stringify(buildApiCatalogDocument(request), null, 2)

      return buildDiscoveryResponse(
        body,
        `application/linkset+json; profile="${API_CATALOG_PROFILE}"`,
        {
          Link: HOMEPAGE_DISCOVERY_LINKS[0],
        },
      )
    }

    if (url.pathname === '/docs/api') {
      const body = request.method === 'HEAD' ? null : buildApiDocsHtml(request)
      return withMarkdownNegotiation(
        request,
        buildDiscoveryResponse(body, 'text/html; charset=utf-8'),
      )
    }

    if (url.pathname === '/api/discovery') {
      const body =
        request.method === 'HEAD'
          ? null
          : JSON.stringify(buildApiDiscoveryDocument(request), null, 2)

      return buildDiscoveryResponse(body, 'application/json; charset=utf-8')
    }

    if (env.INDEXNOW_KEY && url.pathname.endsWith('.txt')) {
      const { handleIndexNowKey } = await import('./indexnow-handler')
      const keyResponse = handleIndexNowKey(url.pathname, request.method, env.INDEXNOW_KEY)
      if (keyResponse) return keyResponse
    }

    const response = await startHandler(request)
    const discoveredResponse = withHomepageDiscoveryHeaders(request, response)
    return withMarkdownNegotiation(request, discoveredResponse)
  },
  async queue(batch: MessageBatch<ScoreRecomputeMessage>, env: Env) {
    const result = await processScoreRecomputeMessages(
      env.DB,
      batch.messages.map((message) => message.body),
    )
    console.log(
      `[score-recompute-queue] ${result.updated}/${result.lotIds.length} lots recomputed from ${result.messageCount} messages`,
    )

    for (const message of batch.messages) {
      message.ack()
    }
  },
}
