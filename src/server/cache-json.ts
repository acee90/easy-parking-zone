import { sql } from 'drizzle-orm'
import { getDb } from '@/db'

/**
 * 서버 함수 결과를 Workers Cache API 에 JSON 으로 둔다.
 * 캐시가 없는 환경(테스트 등)에서는 매번 load 를 부른다. 캐시 읽기·쓰기 실패는 무시한다.
 */
export async function cachedJson<T>(
  key: string,
  ttlSeconds: number,
  load: () => Promise<T>,
): Promise<T> {
  const cache = typeof caches !== 'undefined' ? await caches.open('page-data') : null
  const url = `https://easy-parking.xyz/__internal/${key}`
  const hit = await cache?.match(url).catch(() => undefined)
  if (hit) return (await hit.json()) as T

  const data = await load()
  await cache
    ?.put(
      url,
      new Response(JSON.stringify(data), {
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': `public, max-age=${ttlSeconds}`,
        },
      }),
    )
    .catch(() => {})
  return data
}

/** 지점 캐시가 공용 캐시의 새 값을 받아 오는 간격 */
const COLO_TTL_SECONDS = 3600

/**
 * 전체 주차장을 훑는 집계용 캐시. 지점 캐시(1시간)가 비면 D1 page_cache(0063)에서 한 행을 읽고,
 * 그것도 없거나 지났을 때만 load 를 부른다. 지점이 몇 곳이든 ttlSeconds 에 한 번쯤만 계산한다.
 *
 * 마이그레이션이 적용되면 옛 값을 쓰지 않는다. `d1 execute` 로 데이터를 고쳤다면 page_cache 를 비운다.
 * 표가 없거나 읽기·쓰기에 실패하면 load 결과를 그대로 쓴다. 이용자 입력을 key 로 쓰지 않는다.
 */
export function sharedJson<T>(key: string, ttlSeconds: number, load: () => Promise<T>): Promise<T> {
  return cachedJson(key, Math.min(ttlSeconds, COLO_TTL_SECONDS), async () => {
    const db = getDb()
    const row = (await db
      .get(
        sql`SELECT m.version, c.value
            FROM (SELECT MAX(id) AS version FROM d1_migrations) m
            LEFT JOIN page_cache c
              ON c.key = ${key} AND c.data_version = m.version AND c.expires_at > unixepoch()`,
      )
      .catch(() => null)) as { version: number | null; value: string | null } | null
    if (row?.value) return JSON.parse(row.value) as T

    const data = await load()
    if (row?.version != null) {
      await db
        .run(
          sql`INSERT INTO page_cache (key, value, data_version, expires_at)
              VALUES (${key}, ${JSON.stringify(data)}, ${row.version}, unixepoch() + ${ttlSeconds})
              ON CONFLICT (key) DO UPDATE SET value = excluded.value,
                data_version = excluded.data_version, expires_at = excluded.expires_at`,
        )
        .catch((err) => console.error('[page-cache] write failed', key, err))
    }
    return data
  })
}
