import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  chunkUrls,
  filterSubmittableUrls,
  parseEndpoints,
  parseExplicitUrls,
  parseSitemapEntries,
  resolveIndexNowKey,
  submitBatch,
  verifyKeyFile,
  // @ts-expect-error 타입 선언 없는 .mjs 스크립트
} from '../../scripts/indexnow-submit.mjs'
import { handleIndexNowKey } from './indexnow-handler'

const SAMPLE_KEY = '0123456789abcdef0123456789abcdef'
const OTHER_KEY = 'fedcba9876543210fedcba9876543210'

describe('handleIndexNowKey', () => {
  it('GET 요청에 키 본문을 text/plain 200으로 응답한다', async () => {
    const res = handleIndexNowKey(`/${SAMPLE_KEY}.txt`, 'GET', SAMPLE_KEY)
    expect(res).not.toBeNull()
    expect(res?.status).toBe(200)
    expect(res?.headers.get('Content-Type')).toBe('text/plain; charset=utf-8')
    expect(res?.headers.get('Cache-Control')).toBe('public, max-age=3600')
    expect(await res?.text()).toBe(SAMPLE_KEY)
  })

  it('HEAD 요청은 본문 없이 200으로 응답한다', async () => {
    const res = handleIndexNowKey(`/${SAMPLE_KEY}.txt`, 'HEAD', SAMPLE_KEY)
    expect(res?.status).toBe(200)
    expect(await res?.text()).toBe('')
  })

  it('GET/HEAD 외 메서드는 405와 Allow 헤더를 반환한다', () => {
    const res = handleIndexNowKey(`/${SAMPLE_KEY}.txt`, 'POST', SAMPLE_KEY)
    expect(res?.status).toBe(405)
    expect(res?.headers.get('Allow')).toBe('GET, HEAD')
  })

  it('경로가 다르거나 키가 없거나 형식이 잘못되면 null을 반환한다', () => {
    expect(handleIndexNowKey('/robots.txt', 'GET', SAMPLE_KEY)).toBeNull()
    expect(handleIndexNowKey(`/${SAMPLE_KEY}.txt`, 'GET', undefined)).toBeNull()
    expect(handleIndexNowKey(`/${SAMPLE_KEY}.txt`, 'GET', 'short')).toBeNull()
    expect(handleIndexNowKey('/bad_key!.txt', 'GET', 'bad_key!')).toBeNull()
  })
})

describe('resolveIndexNowKey', () => {
  const tempDirs: string[] = []

  afterEach(() => {
    for (const dir of tempDirs.splice(0)) {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  const makeTempDir = () => {
    const dir = mkdtempSync(join(tmpdir(), 'indexnow-test-'))
    tempDirs.push(dir)
    return dir
  }

  it('환경변수 INDEXNOW_KEY가 있으면 최우선으로 사용한다', () => {
    expect(resolveIndexNowKey({ INDEXNOW_KEY: SAMPLE_KEY }, makeTempDir())).toEqual({
      key: SAMPLE_KEY,
      source: 'env',
      keyFile: `${SAMPLE_KEY}.txt`,
    })
  })

  it('유효하지 않은 INDEXNOW_KEY는 거부한다', () => {
    expect(() => resolveIndexNowKey({ INDEXNOW_KEY: 'short' })).toThrow()
    expect(() => resolveIndexNowKey({ INDEXNOW_KEY: 'invalid_char_key' })).toThrow()
  })

  it('public 디렉터리에서 파일명과 본문이 일치하는 32자리 hex 파일을 자동 탐색한다', () => {
    const dir = makeTempDir()
    writeFileSync(join(dir, 'robots.txt'), 'User-agent: *\n')
    writeFileSync(join(dir, `${SAMPLE_KEY}.txt`), SAMPLE_KEY)

    expect(resolveIndexNowKey({}, dir)).toEqual({
      key: SAMPLE_KEY,
      source: 'public',
      keyFile: `${SAMPLE_KEY}.txt`,
    })
  })

  it('파일명과 본문이 불일치하거나 키 파일이 없으면 오류를 던진다', () => {
    const mismatchDir = makeTempDir()
    writeFileSync(join(mismatchDir, `${SAMPLE_KEY}.txt`), 'different-content')
    expect(() => resolveIndexNowKey({}, mismatchDir)).toThrow()

    const emptyDir = makeTempDir()
    expect(() => resolveIndexNowKey({}, emptyDir)).toThrow()
  })

  it('일치하는 키 파일이 여러 개면 오류를 던진다', () => {
    const dir = makeTempDir()
    writeFileSync(join(dir, `${SAMPLE_KEY}.txt`), SAMPLE_KEY)
    writeFileSync(join(dir, `${OTHER_KEY}.txt`), OTHER_KEY)
    expect(() => resolveIndexNowKey({}, dir)).toThrow()
  })
})

describe('사이트맵 및 URL 필터링', () => {
  const sampleXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>https://easy-parking.xyz/</loc><lastmod>2026-12-09</lastmod></url>
  <url><loc>https://easy-parking.xyz/guides</loc><lastmod>2026-12-21</lastmod></url>
  <url><loc>https://easy-parking.xyz/guides/seongsu-station?a=1&amp;b=2</loc><lastmod>2026-12-20</lastmod></url>
  <url><loc>https://easy-parking.xyz/guides</loc><lastmod>2026-12-19</lastmod></url>
  <url><loc>https://easy-parking.xyz/near/%EC%84%B1%EC%88%98%EC%97%AD-D-0152</loc></url>
</urlset>`

  it('parseSitemapEntries는 loc(&amp; 디코딩), lastmod를 추출하고 중복을 제거한다', () => {
    expect(parseSitemapEntries(sampleXml)).toEqual([
      { loc: 'https://easy-parking.xyz/', lastmod: '2026-12-09' },
      { loc: 'https://easy-parking.xyz/guides', lastmod: '2026-12-21' },
      { loc: 'https://easy-parking.xyz/guides/seongsu-station?a=1&b=2', lastmod: '2026-12-20' },
      { loc: 'https://easy-parking.xyz/near/%EC%84%B1%EC%88%98%EC%97%AD-D-0152', lastmod: null },
    ])
  })

  it('parseExplicitUrls는 줄바꿈/쉼표 분리와 상대 경로 보정을 처리한다', () => {
    expect(parseExplicitUrls('/guides\n https://easy-parking.xyz/near, ,/wiki/all')).toEqual([
      'https://easy-parking.xyz/guides',
      'https://easy-parking.xyz/near',
      'https://easy-parking.xyz/wiki/all',
    ])
  })

  it('filterSubmittableUrls는 sinceDays 경계, prefix, 외부 host 제외, 중복 제거를 적용한다', () => {
    const entries = parseSitemapEntries(sampleXml)
    const now = new Date('2026-12-21T12:00:00Z')

    expect(filterSubmittableUrls(entries, { sinceDays: 1, now })).toEqual({
      urls: [
        'https://easy-parking.xyz/guides',
        'https://easy-parking.xyz/guides/seongsu-station?a=1&b=2',
      ],
      skipped: [],
    })

    expect(filterSubmittableUrls(entries, { prefix: '/near/성수' })).toEqual({
      urls: ['https://easy-parking.xyz/near/%EC%84%B1%EC%88%98%EC%97%AD-D-0152'],
      skipped: [],
    })

    expect(
      filterSubmittableUrls(entries, {
        explicitUrls: [
          'https://easy-parking.xyz/guides',
          'https://easy-parking.xyz/guides',
          'https://evil.example.com/spam',
          'ftp://easy-parking.xyz/file',
          'not-a-url',
        ],
      }),
    ).toEqual({
      urls: ['https://easy-parking.xyz/guides'],
      skipped: ['https://evil.example.com/spam', 'ftp://easy-parking.xyz/file', 'not-a-url'],
    })
  })

  it('chunkUrls는 배치 크기로 배열을 나눈다', () => {
    expect(chunkUrls(['a', 'b', 'c', 'd', 'e'], 2)).toEqual([['a', 'b'], ['c', 'd'], ['e']])
  })

  it('parseEndpoints는 기본값, 중복 제거, 잘못된 URL 거부를 처리한다', () => {
    expect(parseEndpoints('')).toEqual(['https://api.indexnow.org/indexnow'])
    expect(
      parseEndpoints(
        'https://api.indexnow.org/indexnow, https://searchadvisor.naver.com/indexnow, https://api.indexnow.org/indexnow',
      ),
    ).toEqual(['https://api.indexnow.org/indexnow', 'https://searchadvisor.naver.com/indexnow'])
    expect(() => parseEndpoints('api.indexnow.org/indexnow')).toThrow()
  })
})

describe('verifyKeyFile 및 submitBatch', () => {
  it('verifyKeyFile은 200 일치 시 성공하고 404 후 재시도한다', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response('not found', { status: 404 }))
      .mockResolvedValueOnce(new Response(SAMPLE_KEY, { status: 200 }))

    const res = await verifyKeyFile(`https://easy-parking.xyz/${SAMPLE_KEY}.txt`, SAMPLE_KEY, {
      fetchImpl: fetchMock,
      waitSeconds: 5,
      intervalMs: 1,
    })

    expect(res).toEqual({ ok: true, attempts: 2 })
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('verifyKeyFile은 본문이 다르면 실패한다', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('wrong', { status: 200 }))

    await expect(
      verifyKeyFile(`https://easy-parking.xyz/${SAMPLE_KEY}.txt`, SAMPLE_KEY, {
        fetchImpl: fetchMock,
        waitSeconds: 0,
      }),
    ).rejects.toThrow('일치하지 않음')
  })

  it('submitBatch는 정확한 JSON 본문과 헤더로 전송하고 200/202를 성공 처리한다', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('', { status: 202 }))
    const urlList = ['https://easy-parking.xyz/guides']
    const keyLocation = `https://easy-parking.xyz/${SAMPLE_KEY}.txt`

    const res = await submitBatch({
      endpoint: 'https://api.indexnow.org/indexnow',
      host: 'easy-parking.xyz',
      key: SAMPLE_KEY,
      keyLocation,
      urlList,
      fetchImpl: fetchMock,
      delayMs: 1,
    })

    expect(res).toEqual({
      ok: true,
      status: 202,
      endpoint: 'https://api.indexnow.org/indexnow',
      count: 1,
    })
    expect(fetchMock).toHaveBeenCalledWith('https://api.indexnow.org/indexnow', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({
        host: 'easy-parking.xyz',
        key: SAMPLE_KEY,
        keyLocation,
        urlList,
      }),
    })
  })

  it('submitBatch는 429/500에서 재시도하고 403/422에서는 즉시 실패한다', async () => {
    const retryMock = vi
      .fn()
      .mockResolvedValueOnce(new Response('rate limited', { status: 429 }))
      .mockResolvedValueOnce(new Response('server error', { status: 500 }))
      .mockResolvedValueOnce(new Response('', { status: 200 }))

    const retryRes = await submitBatch({
      endpoint: 'https://api.indexnow.org/indexnow',
      host: 'easy-parking.xyz',
      key: SAMPLE_KEY,
      keyLocation: `https://easy-parking.xyz/${SAMPLE_KEY}.txt`,
      urlList: ['https://easy-parking.xyz/guides'],
      fetchImpl: retryMock,
      tries: 3,
      delayMs: 1,
    })
    expect(retryRes.ok).toBe(true)
    expect(retryMock).toHaveBeenCalledTimes(3)

    const fastFailMock = vi.fn().mockResolvedValue(new Response('forbidden', { status: 403 }))
    const failRes = await submitBatch({
      endpoint: 'https://api.indexnow.org/indexnow',
      host: 'easy-parking.xyz',
      key: SAMPLE_KEY,
      keyLocation: `https://easy-parking.xyz/${SAMPLE_KEY}.txt`,
      urlList: ['https://easy-parking.xyz/guides'],
      fetchImpl: fastFailMock,
      tries: 3,
      delayMs: 1,
    })
    expect(failRes.ok).toBe(false)
    expect(failRes.status).toBe(403)
    expect(fastFailMock).toHaveBeenCalledTimes(1)
  })
})
