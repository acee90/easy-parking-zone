/** parking_lots p가 가리키는 종일 무료 여부. 목록·지도·목적지 집계에서 같은 기준을 쓴다. */
export const ALL_DAY_FREE_SQL = `(p.is_free = 1
  AND COALESCE(CAST(p.base_fee AS REAL), 0) <= 0
  AND COALESCE(CAST(p.extra_fee AS REAL), 0) <= 0
  AND COALESCE(CAST(p.daily_max AS REAL), 0) <= 0)`

/** 무료라고 단언할 수 있는 곳. `isConfirmedFree`(free-parking.ts)와 같은 기준이다. */
export const CONFIRMED_FREE_SQL = `(${ALL_DAY_FREE_SQL} AND p.id GLOB '[0-9]*' AND p.type <> '부설'
  AND COALESCE(p.notes, '') NOT LIKE '%버스%전용%' AND COALESCE(p.notes, '') NOT LIKE '임시%폐쇄%')`
