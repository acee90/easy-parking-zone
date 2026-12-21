export const INDEXNOW_KEY_PATTERN = /^[a-zA-Z0-9-]{8,128}$/

export function handleIndexNowKey(
  pathname: string,
  method: string,
  configuredKey?: string,
): Response | null {
  const key = configuredKey?.trim() ?? ''
  if (!key || !INDEXNOW_KEY_PATTERN.test(key)) {
    return null
  }
  if (pathname !== `/${key}.txt`) {
    return null
  }
  if (method !== 'GET' && method !== 'HEAD') {
    return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } })
  }
  return new Response(method === 'HEAD' ? null : key, {
    status: 200,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  })
}
