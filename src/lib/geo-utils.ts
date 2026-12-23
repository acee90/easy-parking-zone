/** Haversine distance in km between two points */
export function getDistance(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371
  const dLat = toRad(lat2 - lat1)
  const dLng = toRad(lng2 - lng1)
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

function toRad(deg: number) {
  return (deg * Math.PI) / 180
}

/**
 * 정방위각(from → to). 0 = 정북, 시계방향으로 증가(동 = 90).
 * 네이버 Panorama의 `pov.pan`과 같은 규약이라 그대로 넘길 수 있다.
 */
export function getBearing(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const φ1 = toRad(lat1)
  const φ2 = toRad(lat2)
  const Δλ = toRad(lng2 - lng1)
  const y = Math.sin(Δλ) * Math.cos(φ2)
  const x = Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(Δλ)
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360
}

/** Default center: 서울 시청 */
export const DEFAULT_CENTER = { lat: 37.5666, lng: 126.9784 }
export const DEFAULT_ZOOM = Number(import.meta.env.VITE_DEFAULT_ZOOM) || 17

/** Difficulty score → 아이콘 (6단계) */
export function getDifficultyIcon(score: number | null): string {
  if (score === null) return '🅿️' // 데이터 없음
  if (score >= 4.0) return '😊' // 쉬움
  if (score >= 3.3) return '🙂' // 무난
  if (score >= 2.7) return '😐' // 보통
  if (score >= 2.0) return '😕' // 별로
  if (score >= 1.5) return '💀' // 비추
  return '🔥' // 헬
}

/** Difficulty score → Tailwind bg color class (6단계) */
export function getDifficultyColor(score: number | null): string {
  if (score === null) return 'bg-gray-400'
  if (score >= 4.0) return 'bg-green-500'
  if (score >= 3.3) return 'bg-green-300'
  if (score >= 2.7) return 'bg-zinc-300'
  if (score >= 2.0) return 'bg-amber-400'
  if (score >= 1.5) return 'bg-orange-500'
  return 'bg-red-500'
}

/** Difficulty score to label (6단계) */
export function getDifficultyLabel(score: number | null): string {
  if (score === null) return '데이터 없음'
  if (score >= 4.0) return '쉬움'
  if (score >= 3.3) return '무난'
  if (score >= 2.7) return '보통'
  if (score >= 2.0) return '별로'
  if (score >= 1.5) return '비추'
  return '헬'
}

type Reliability = 'confirmed' | 'estimated' | 'reference' | 'structural' | 'none'

/**
 * 화면에 점수로 보여 줄 수 있는 쉬움 점수. 근거가 모자라면 null.
 *
 * `score` 는 후기가 없는 곳에도 채워져 있다 — 이름과 면수로 만든 구조 추정치(3.0 안팎)다.
 * 이용자 후기가 뒷받침하는 `confirmed`·`estimated` 만 점수로 읽히게 한다.
 * 점수를 그리거나 문장에 넣는 자리는 `difficulty.score` 대신 이 함수를 쓴다.
 */
export function getEvidencedScore(difficulty: {
  score: number | null
  reliability?: Reliability
}): number | null {
  const { score, reliability } = difficulty
  return reliability === 'confirmed' || reliability === 'estimated' ? score : null
}

/** 「초보 추천·주의」를 붙이는 데 필요한 최소 리뷰 수. 한두 건으로는 한 사람의 경험이 결론이 된다 */
export const MIN_BADGE_REVIEWS = 3

/** 「초보 추천·주의」 판정. 점수가 있어도 리뷰가 모자라면 null — 점수만 보여 준다 */
export function getBeginnerBadge(difficulty: {
  score: number | null
  reviewCount: number
  reliability?: Reliability
}): 'easy' | 'hard' | null {
  const score = getEvidencedScore(difficulty)
  if (score === null || difficulty.reviewCount < MIN_BADGE_REVIEWS) return null
  if (score >= 4.0) return 'easy'
  return score < 2.0 ? 'hard' : null
}

/**
 * 상세페이지의 쉬움 한 줄. 리뷰 3건 전에는 한두 사람의 경험이라 점수를 앞세우지 않는다.
 * `average` 는 실제 이용자 별점의 평균이고, 3건부터 쓰는 `score` 는 구조까지 합친 점수다.
 */
export function describeEase(
  difficulty: { score: number | null; reliability?: Reliability },
  reviewCount: number,
  average: number | null,
): string {
  if (reviewCount <= 0) return '아직 후기 없음'
  const score = getEvidencedScore(difficulty)
  if (reviewCount >= MIN_BADGE_REVIEWS && score !== null) {
    return `쉬움 점수 ${score.toFixed(1)} · ${getDifficultyLabel(score)} · 이용자 ${reviewCount.toLocaleString('ko-KR')}명`
  }
  if (average === null) return `이용자 ${reviewCount}명이 평가`
  const word = average >= 3.5 ? '쉬웠다고' : average >= 2.5 ? '보통이었다고' : '어려웠다고'
  if (reviewCount === 1) return `이용자 1명이 ${word} 평가`
  const level = average >= 3.5 ? '쉬움' : average >= 2.5 ? '보통' : '어려움'
  return `이용자 ${reviewCount}명 평가 · 평균 ${level}`
}

/** 신뢰도 등급 → 뱃지 표시 정보 (null = 뱃지 불필요) */
export function getReliabilityBadge(reliability: Reliability | undefined): {
  label: string
  className: string
} | null {
  switch (reliability) {
    case 'confirmed':
    case 'estimated':
      return null // 충분한 데이터 — 뱃지 불필요
    case 'reference':
      return { label: '참고', className: 'border-amber-300 text-amber-600' }
    default:
      return { label: '데이터 부족', className: 'border-gray-300 text-gray-500' }
  }
}
