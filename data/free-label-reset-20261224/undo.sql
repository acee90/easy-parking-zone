-- 0062 가 지운 무료 표기를 되돌린다. 그 뒤 요금이 새로 들어온 곳은 건드리지 않는다.
UPDATE parking_lots SET is_free = (SELECT b.is_free FROM free_label_reset_20261224 b WHERE b.id = parking_lots.id)
WHERE id IN (SELECT id FROM free_label_reset_20261224)
  AND is_free = 0
  AND COALESCE(CAST(base_fee AS REAL), 0) <= 0
  AND COALESCE(CAST(extra_fee AS REAL), 0) <= 0
  AND COALESCE(CAST(daily_max AS REAL), 0) <= 0;
