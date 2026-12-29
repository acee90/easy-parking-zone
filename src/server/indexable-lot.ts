import { POPULAR_DESTINATIONS } from '@/lib/popular-destinations'
import { SEARCH_TRAFFIC_LOTS } from '@/lib/search-traffic-lots'
import { MIN_DETAIL_SIGNALS, MIN_EDITORIAL_LENGTH } from '@/lib/seo-indexing'
import { VERIFIED_PARKING_GUIDES } from '@/lib/verified-parking-guides'

const guideIds = VERIFIED_PARKING_GUIDES.map(({ id }) => `'${id}'`).join(', ')
const destinationIds = POPULAR_DESTINATIONS.map(({ id }) => `'${id}'`).join(', ')
const trimText = (column: string) => `trim(COALESCE(${column}, ''), char(9,10,13,32))`
const hasText = (column: string) => `length(${trimText(column)}) > 0`
const hasEditorial = (column: string) => `length(${trimText(column)}) >= ${MIN_EDITORIAL_LENGTH}`
const editorial = [
  'p.curation_reason',
  's.ai_summary',
  's.ai_tip_pricing',
  's.ai_tip_visit',
  's.ai_tip_alternative',
]
const times = [
  'weekday_start',
  'weekday_end',
  'saturday_start',
  'saturday_end',
  'holiday_start',
  'holiday_end',
]
const hours = times
  .map((column) => `${trimText(`p.${column}`)} NOT IN ('', '00:00', '0:00', '정보없음', '-')`)
  .join(' OR ')
const fee = `p.is_free = 1 OR CAST(p.base_time AS REAL) > 0 OR CAST(p.base_fee AS REAL) > 0
  OR CAST(p.extra_time AS REAL) > 0 OR CAST(p.extra_fee AS REAL) > 0
  OR typeof(p.daily_max) IN ('integer', 'real')`

// 활성 제보는 그룹별로 하나다. 검증된 제보만 신호가 되고, 미검증 제보는 상세 메타와 같이 제외한다.
// SQLite는 상관없는 IN 서브쿼리를 결과 집합마다 한 번만 평가한다.
function officialField(group: 'spaces' | 'hours' | 'fee', base: string) {
  const ids = (status: string) =>
    `SELECT parking_lot_id FROM lot_field_edits WHERE field_group = '${group}' AND status = '${status}' AND json_valid(payload)`
  return `(p.id IN (${ids('verified')}) OR ((${base}) AND p.id NOT IN (${ids('applied')})))`
}

const signals = [
  officialField('spaces', 'p.total_spaces > 0'),
  officialField('hours', hours),
  `(${officialField('fee', fee)} OR typeof(p.monthly_pass) IN ('integer', 'real'))`,
  hasText('p.phone'),
  hasText('p.payment_methods'),
  hasEditorial('p.notes'),
  "s.review_count > 0 OR (s.final_score IS NOT NULL AND s.reliability <> 'none')",
  hasText('p.verified_source'),
  'CASE WHEN json_valid(p.poi_tags) THEN json_array_length(p.poi_tags) > 0 ELSE 0 END',
]
  .map((signal) => `CASE WHEN ${signal} THEN 1 ELSE 0 END`)
  .join(' + ')

// 구조화 정보만 있는 곳은 이미 발견 경로가 있었거나 검색 유입이 확인된 역 주변부터 싣는다.
// robots가 허용하는 나머지 상세는 그대로 열어 둔다. 기본값 is_free=0은 가산점이 아니다.
const structuralCohort = `(
  (CASE WHEN p.total_spaces > 0 THEN 1 ELSE 0 END
   + CASE WHEN p.phone IS NOT NULL AND p.phone <> '' THEN 1 ELSE 0 END
   + CASE WHEN p.curation_tag IS NOT NULL THEN 1 ELSE 0 END) >= 2
  OR s.ai_summary IS NOT NULL OR p.curation_reason IS NOT NULL
  OR p.id IN (SELECT parking_lot_id FROM destination_lots WHERE destination_id IN (${destinationIds}))
)`

/** /wiki/all 탐색 목록의 후보. 사이트맵은 이 목록과 별도로 편집한다. */
export const INDEXABLE_LOT_SQL = `(
  p.id IN (${guideIds})
  OR ${editorial.map(hasEditorial).join(' OR ')}
  OR (${structuralCohort} AND (${signals}) >= ${MIN_DETAIL_SIGNALS})
  OR EXISTS (SELECT 1 FROM user_reviews r WHERE r.parking_lot_id = p.id AND r.is_seed = 0)
)`

// 제보가 반영된 값은 확인 상태에 따라 상세의 판정이 달라지므로, 제보가 없는 원본 값만 센다.
const completeBasicInfo = `(
  CAST(p.base_fee AS REAL) > 0 AND (${hours}) AND p.total_spaces > 0 AND ${hasText('p.phone')}
  AND p.id NOT IN (
    SELECT parking_lot_id FROM lot_field_edits WHERE status IN ('applied', 'verified')
  )
)`

/** 사이트맵에 싣는 상세. `shouldIndexParkingDetail`이 색인을 허용하는 곳만 포함해야 한다. */
export const SITEMAP_LOT_SQL = `(
  ${editorial.map(hasEditorial).join(' OR ')}
  OR ${completeBasicInfo}
  OR p.id IN (${SEARCH_TRAFFIC_LOTS.map(({ id }) => `'${id}'`).join(', ')})
  OR EXISTS (SELECT 1 FROM user_reviews r WHERE r.parking_lot_id = p.id AND r.is_seed = 0)
)`
