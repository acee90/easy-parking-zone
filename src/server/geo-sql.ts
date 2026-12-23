/**
 * 위도 범위를 0.01도 띠 목록으로 바꾼 조건. idx_parking_lots_lat_band(0061)를 타게 한다.
 *
 * lat·lng 단일 인덱스는 한쪽 축만 좁혀 전국을 가로지르는 띠를 통째로 읽는다.
 * 띠의 가장자리는 범위보다 넓으므로 `lat BETWEEN` 조건을 반드시 함께 쓴다.
 * 결과는 숫자만 담으므로 sql.raw 에 넣어도 안전하다.
 */
export function latBandSql(latColumn: 'lat' | 'p.lat', south: number, north: number): string {
  const first = Math.trunc(south * 100)
  const last = Math.trunc(north * 100)
  if (!Number.isFinite(first) || !Number.isFinite(last) || last < first || last - first > 100)
    throw new Error('invalid latitude range')
  const bands = Array.from({ length: last - first + 1 }, (_, i) => first + i)
  return `CAST(${latColumn} * 100 AS INTEGER) IN (${bands.join(',')})`
}
