/**
 * 목적지(/near) 주변 주차장 목록을 다시 계산한다.
 * 주차장을 대량으로 추가·병합·삭제한 뒤 실행한다. 목적지 자체는 늘리거나 지우지 않는다.
 *
 *   bun scripts/near/recompute-destination-lots.ts [--out=파일.sql]
 *
 * 운영 D1 을 읽기만 하고(약 7만 행) 바뀐 행만 담은 SQL 파일을 만든다. 적용 명령은 끝에 출력한다.
 */
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { EDITORIAL_GUIDES } from '../../src/lib/editorial-guides'
import {
  type CandidateLot,
  DEFAULT_GATE,
  dedupeTwins,
  distanceMeters,
} from '../../src/lib/near/gate'
import { walkMinutes } from '../../src/lib/parking-fee'
import { CONFIRMED_FREE_SQL } from '../../src/server/parking-price-sql'

const RADIUS_M = DEFAULT_GATE.radiusM
/** 거리 계산 전에 거르는 상자. 위도 0.012도는 약 1.3km */
const BBOX_LAT = 0.012
const BBOX_LNG = 0.016
const ROWS_PER_INSERT = 100

const out =
  process.argv.find((a) => a.startsWith('--out='))?.slice(6) ??
  join(tmpdir(), 'destination-lots.sql')

function query<T>(sql: string): T[] {
  const stdout = execFileSync(
    'npx',
    ['wrangler', 'd1', 'execute', 'parking-db', '--remote', '--json', '--command', sql],
    { encoding: 'utf-8', maxBuffer: 256 * 1024 * 1024, stdio: ['ignore', 'pipe', 'inherit'] },
  )
  return (JSON.parse(stdout) as { results: T[] }[])[0].results
}

const esc = (s: string) => s.replace(/'/g, "''")

type LotRow = {
  id: string
  name: string
  lat: number
  lng: number
  total_spaces: unknown
  confirmed_free: number
}
type DestRow = {
  id: string
  name: string
  lat: number
  lng: number
  lot_count: number
  free_count: number
}
type LinkRow = {
  destination_id: string
  parking_lot_id: string
  distance_m: number
  walk_minutes: number
  rank: number
}

const dests = query<DestRow>(
  'SELECT id, name, lat, lng, lot_count, free_count FROM destinations ORDER BY id',
)
// id 순이면 공공데이터(숫자)가 앞에 와 중복 판정에서 남고, 결과가 실행마다 같다
const lotRows = query<LotRow>(
  `SELECT id, name, lat, lng, total_spaces, ${CONFIRMED_FREE_SQL} AS confirmed_free
   FROM parking_lots p ORDER BY id`.replace(/\s+/g, ' '),
)
const existing = query<LinkRow>(
  'SELECT destination_id, parking_lot_id, distance_m, walk_minutes, rank FROM destination_lots',
)
const free = new Set(lotRows.filter((l) => l.confirmed_free === 1).map((l) => l.id))
const lots: CandidateLot[] = lotRows.map((l) => ({
  id: l.id,
  name: l.name,
  lat: Number(l.lat),
  lng: Number(l.lng),
  totalSpaces: Number(l.total_spaces) || 0,
  isFree: free.has(l.id),
  baseFee: null,
  evidenceSourceId: null,
}))

const before = new Map<string, Map<string, LinkRow>>()
for (const row of existing) {
  const m = before.get(row.destination_id) ?? new Map<string, LinkRow>()
  m.set(row.parking_lot_id, row)
  before.set(row.destination_id, m)
}
// 가이드 본문이 직접 가리키는 주차장은 목록에서 빠지면 안 된다
const pinned = new Map(
  EDITORIAL_GUIDES.map((g) => [
    g.destinationId,
    new Set([...g.picks.map((p) => p.lotId), ...g.comparisonLotIds, g.keyFact.lotId]),
  ]),
)

const upserts: string[] = []
const deletes: string[] = []
const counts: string[] = []
const problems: string[] = []
let total = 0

for (const d of dests) {
  // 반경을 먼저 자른다. 중복 쌍에서 남긴 쪽만 1km 밖이면 둘 다 사라지기 때문이다
  const near = lots.filter(
    (l) =>
      Math.abs(l.lat - d.lat) <= BBOX_LAT &&
      Math.abs(l.lng - d.lng) <= BBOX_LNG &&
      Math.round(distanceMeters(d.lat, d.lng, l.lat, l.lng)) <= RADIUS_M,
  )
  const keep = pinned.get(d.id) ?? new Set<string>()
  const { kept, twins } = dedupeTwins(near)
  const keptIds = new Set(kept.map((l) => l.id))
  // 가이드가 가리키는 쪽이 중복으로 빠졌으면 짝과 자리를 바꾼다
  for (const [stay, dropped] of twins) {
    if (!keep.has(dropped)) continue
    keptIds.add(dropped)
    if (!keep.has(stay)) keptIds.delete(stay)
  }
  const ranked = near
    .filter((l) => keptIds.has(l.id))
    .map((l) => ({ id: l.id, m: Math.round(distanceMeters(d.lat, d.lng, l.lat, l.lng)) }))
    .sort((a, b) => a.m - b.m || (a.id < b.id ? -1 : 1))
  const ids = new Set(ranked.map((l) => l.id))
  for (const id of keep) if (!ids.has(id)) problems.push(`${d.name}(${d.id}): 가이드 주차장 ${id}`)
  if (ranked.length === 0) problems.push(`${d.name}(${d.id}): 주변 주차장 0곳`)

  const old = before.get(d.id) ?? new Map<string, LinkRow>()
  ranked.forEach((l, i) => {
    const rank = i + 1
    const walk = walkMinutes(l.m / 1000)
    const o = old.get(l.id)
    if (o && o.distance_m === l.m && o.walk_minutes === walk && o.rank === rank) return
    upserts.push(`('${esc(d.id)}','${esc(l.id)}',${l.m},${walk},${rank})`)
  })
  for (const id of old.keys()) {
    if (!ids.has(id)) {
      deletes.push(
        `DELETE FROM destination_lots WHERE destination_id='${esc(d.id)}' AND parking_lot_id='${esc(id)}';`,
      )
    }
  }
  const freeCount = ranked.filter((l) => free.has(l.id)).length
  if (d.lot_count !== ranked.length || d.free_count !== freeCount) {
    counts.push(
      `UPDATE destinations SET lot_count=${ranked.length}, free_count=${freeCount}, updated_at=datetime('now') WHERE id='${esc(d.id)}';`,
    )
  }
  total += ranked.length
}

console.log(
  `목적지 ${dests.length}곳: ${existing.length} → ${total}행 (추가·변경 ${upserts.length}, 삭제 ${deletes.length}, 개수 갱신 ${counts.length})`,
)
if (problems.length > 0) {
  console.error(`확인이 필요해 SQL 을 만들지 않았습니다:\n${problems.join('\n')}`)
  process.exit(1)
}

const inserts: string[] = []
for (let i = 0; i < upserts.length; i += ROWS_PER_INSERT) {
  inserts.push(
    `INSERT INTO destination_lots (destination_id, parking_lot_id, distance_m, walk_minutes, rank) VALUES\n${upserts.slice(i, i + ROWS_PER_INSERT).join(',\n')}\nON CONFLICT (destination_id, parking_lot_id) DO UPDATE SET distance_m=excluded.distance_m, walk_minutes=excluded.walk_minutes, rank=excluded.rank;`,
  )
}
// 목적지 개수와 지역별 목록을 담은 공용 캐시도 함께 비운다
writeFileSync(out, `${[...deletes, ...inserts, ...counts, 'DELETE FROM page_cache;'].join('\n')}\n`)
console.log(`SQL: ${out}\n적용: npx wrangler d1 execute parking-db --remote --file=${out}`)
