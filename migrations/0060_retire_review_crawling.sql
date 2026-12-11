-- Preserve parking_lot_stats.ai_summary and its tips, plus first-party reviews.
DELETE FROM content_reports
WHERE target_type IN ('web_source', 'media')
   OR (target_type = 'review' AND target_id IN (
     SELECT id FROM user_reviews WHERE is_seed = 1 OR source_type IS NOT NULL
   ));

DELETE FROM user_reviews WHERE is_seed = 1 OR source_type IS NOT NULL;

-- Recompute cached scores from the remaining reviews and the existing structural prior.
-- Matches scoring-engine-core's review weight, 365-day decay and curation cap.
WITH weighted AS (
  SELECT parking_lot_id, overall_score,
         COALESCE(pow(0.5, max(0, julianday('now') - julianday(created_at)) / 365.0), 0.5) AS weight
  FROM user_reviews
), reviews AS (
  SELECT parking_lot_id, count(*) AS review_count,
         round(sum(overall_score * weight) / sum(weight), 2) AS review_score
  FROM weighted GROUP BY parking_lot_id
), scores AS (
  SELECT s.parking_lot_id, s.structural_prior AS prior, p.curation_tag,
         COALESCE(r.review_count, 0) AS review_count, r.review_score,
         3 * COALESCE(r.review_count, 0) AS n_effective
  FROM parking_lot_stats s
  JOIN parking_lots p ON p.id = s.parking_lot_id
  LEFT JOIN reviews r ON r.parking_lot_id = s.parking_lot_id
)
UPDATE parking_lot_stats AS s
SET review_count = scores.review_count,
    review_score = scores.review_score,
    web_count = 0,
    web_score = NULL,
    n_effective = scores.n_effective,
    final_score = round(min(
      CASE WHEN scores.curation_tag = 'hell' THEN 2.9 ELSE 5.0 END,
      max(1.0, COALESCE(
        (2.5 * scores.prior + scores.n_effective * scores.review_score) / (2.5 + scores.n_effective),
        scores.prior
      ))
    ), 2),
    reliability = CASE
      WHEN scores.n_effective >= 5 THEN 'confirmed'
      WHEN scores.n_effective > 0 THEN 'estimated'
      WHEN scores.prior <> 3.0 THEN 'structural'
      ELSE 'none'
    END
FROM scores
WHERE scores.parking_lot_id = s.parking_lot_id;

UPDATE destination_lots SET evidence = NULL WHERE evidence LIKE 'web_source:%';
UPDATE nearby_places SET source_blog_ids = NULL WHERE source_blog_ids IS NOT NULL;

DROP TABLE IF EXISTS web_source_ai_matches;
DROP TABLE IF EXISTS web_sources;
DROP TABLE IF EXISTS web_sources_missed;
DROP TABLE IF EXISTS web_sources_raw_body;
DROP TABLE IF EXISTS web_sources_raw;
DROP TABLE IF EXISTS parking_media;
DROP TABLE IF EXISTS cafe_signal_lots;
DROP TABLE IF EXISTS cafe_signals;
DROP TABLE IF EXISTS poi_unmatched;
DROP TABLE IF EXISTS curation_candidates;
DROP TABLE IF EXISTS lot_alternatives;
DROP TABLE IF EXISTS crawl_progress;
DROP TABLE IF EXISTS crawl_queue;
DROP TABLE IF EXISTS seen_sources;
DROP TABLE IF EXISTS pipeline_daily_stats;
