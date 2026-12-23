/**
 * 스코어링 엔진 — Workers 호환 (D1 바인딩 직접 사용)
 *
 * 변경된 주차장 ID만 받아서 해당 건의 점수를 재계산한다.
 */
import {
  applyCurationCap,
  computeFinalScore,
  computeSourceScores,
  computeStructuralPrior,
  type ReviewSignal,
  type ScoringLot,
} from './scoring-engine-core'

interface ParkingLotRow extends ScoringLot {
  id: string
}

// ── 공개 API: 특정 주차장 ID 목록의 점수 재계산 ──

export async function recomputeStats(
  db: D1Database,
  lotIds: string[],
): Promise<{ updated: number }> {
  if (lotIds.length === 0) return { updated: 0 }

  const now = new Date()
  const placeholders = lotIds.map(() => '?').join(',')

  // 두 조회를 한 번의 왕복으로 묶는다
  const [lots, reviews] = (await db.batch([
    db
      .prepare(
        `SELECT id, name, type, total_spaces, is_free, notes, curation_tag
       FROM parking_lots
       WHERE id IN (${placeholders})`,
      )
      .bind(...lotIds),
    db
      .prepare(
        `SELECT parking_lot_id, overall_score, is_seed, source_type, created_at
       FROM user_reviews
       WHERE parking_lot_id IN (${placeholders}) AND is_seed = 0 AND source_type IS NULL`,
      )
      .bind(...lotIds),
  ])) as [D1Result<ParkingLotRow>, D1Result<ReviewSignal & { parking_lot_id: string }>]

  if (!lots.results || lots.results.length === 0) return { updated: 0 }

  const reviewsByLot = new Map<string, ReviewSignal[]>()
  for (const review of reviews.results ?? []) {
    if (!reviewsByLot.has(review.parking_lot_id)) reviewsByLot.set(review.parking_lot_id, [])
    reviewsByLot.get(review.parking_lot_id)?.push(review)
  }

  const batch: D1PreparedStatement[] = []

  for (const lot of lots.results) {
    const prior = computeStructuralPrior(lot)
    const sources = computeSourceScores(reviewsByLot.get(lot.id) ?? [], [], now)
    const { finalScore: rawFinalScore, reliability } = computeFinalScore(prior, sources)
    const finalScore = applyCurationCap(lot, rawFinalScore)

    batch.push(
      db
        .prepare(
          `INSERT INTO parking_lot_stats
           (parking_lot_id, structural_prior, review_score, review_count, web_score, web_count,
            n_effective, final_score, reliability, computed_at)
           VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, datetime('now'))
           ON CONFLICT(parking_lot_id) DO UPDATE SET
             structural_prior = excluded.structural_prior,
             review_score = excluded.review_score,
             review_count = excluded.review_count,
             web_score = excluded.web_score,
             web_count = excluded.web_count,
             n_effective = excluded.n_effective,
             final_score = excluded.final_score,
             reliability = excluded.reliability,
             computed_at = excluded.computed_at`,
        )
        .bind(
          lot.id,
          prior,
          sources.reviewScore,
          sources.reviewCount,
          sources.webScore,
          sources.webCount,
          sources.nEffective,
          finalScore,
          reliability,
        ),
    )
  }

  if (batch.length > 0) {
    const CHUNK = 500
    for (let i = 0; i < batch.length; i += CHUNK) {
      await db.batch(batch.slice(i, i + CHUNK))
    }
  }

  return { updated: batch.length }
}
