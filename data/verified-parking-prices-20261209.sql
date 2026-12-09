-- 2026-12-09 운영기관 대조. 요금의 출처 URL과 회차·구매 조건은 verified-parking-guides.ts에 있다.
-- 기존 데이터에 별도로 있는 월 정기권과 일 상한은 새 근거가 있을 때만 갱신한다.
WITH verified(id, base_time, base_fee, extra_time, extra_fee, daily_max, monthly_pass) AS (VALUES
  ('KA-1869470080', 5, 250, 5, 250, NULL, NULL),
  ('KA-1512554530', 30, 0, 10, 1000, NULL, NULL),
  ('KA-615967192', 15, 1500, 15, 1500, NULL, NULL),
  ('KA-1716643525', 30, 1200, 10, 300, 15000, 140000),
  ('KA-17938383', 60, 3000, 10, 800, NULL, NULL),
  ('KA-2056009871', 30, 3000, 10, 1000, 45000, NULL),
  ('KA-27593534', 30, 0, 10, 1000, NULL, NULL),
  ('KA-644595051', 360, 0, 10, 500, 18000, NULL)
)
UPDATE parking_lots AS p SET
  is_free = 0, base_time = v.base_time, base_fee = v.base_fee,
  extra_time = v.extra_time, extra_fee = v.extra_fee,
  daily_max = COALESCE(v.daily_max, p.daily_max),
  monthly_pass = COALESCE(v.monthly_pass, p.monthly_pass),
  verified_source = 'official_parking_guide', verified_at = datetime('now'), updated_at = datetime('now')
FROM verified AS v
WHERE p.id = v.id AND COALESCE(date(p.verified_at), '') <= '2026-12-09'
  AND (p.is_free <> 0 OR p.base_time IS NOT v.base_time OR p.base_fee IS NOT v.base_fee
    OR p.extra_time IS NOT v.extra_time OR p.extra_fee IS NOT v.extra_fee
    OR (v.daily_max IS NOT NULL AND p.daily_max IS NOT v.daily_max)
    OR (v.monthly_pass IS NOT NULL AND p.monthly_pass IS NOT v.monthly_pass));

UPDATE parking_lots SET total_spaces = 46, weekday_start = '09:00', weekday_end = '19:00',
  saturday_start = '09:00', saturday_end = '19:00', holiday_start = '09:00', holiday_end = '19:00',
  updated_at = datetime('now')
WHERE id = 'KA-1869470080' AND COALESCE(date(verified_at), '') <= '2026-12-09'
  AND (total_spaces <> 46 OR weekday_start IS NOT '09:00' OR weekday_end IS NOT '19:00'
    OR saturday_start IS NOT '09:00' OR saturday_end IS NOT '19:00'
    OR holiday_start IS NOT '09:00' OR holiday_end IS NOT '19:00');

UPDATE parking_lots SET total_spaces = 353, updated_at = datetime('now')
WHERE id = 'KA-1716643525' AND COALESCE(date(verified_at), '') <= '2026-12-09' AND total_spaces <> 353;

-- 반경 표의 실제 행으로 재집계한다. 과거 발행 당시 수치를 재사용하지 않는다.
WITH counts AS (
  SELECT d.id, COUNT(p.id) AS lots,
    COUNT(CASE WHEN p.is_free = 1 AND COALESCE(CAST(p.base_fee AS REAL), 0) <= 0
      AND COALESCE(CAST(p.extra_fee AS REAL), 0) <= 0 AND COALESCE(CAST(p.daily_max AS REAL), 0) <= 0 THEN 1 END) AS free
  FROM destinations d LEFT JOIN destination_lots dl ON dl.destination_id = d.id
  LEFT JOIN parking_lots p ON p.id = dl.parking_lot_id GROUP BY d.id
)
UPDATE destinations AS d SET free_count = c.free, lot_count = c.lots, updated_at = datetime('now')
FROM counts c WHERE c.id = d.id AND (d.free_count <> c.free OR d.lot_count <> c.lots);

UPDATE destinations SET updated_at = '2026-12-09'
WHERE date(updated_at) < '2026-12-09' AND id IN (
  SELECT destination_id FROM destination_lots WHERE parking_lot_id IN (
    'KA-1869470080','KA-1512554530','KA-615967192','KA-1716643525','KA-17938383',
    'KA-2056009871','KA-27593534','KA-644595051'
  )
);
