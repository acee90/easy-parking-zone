-- 자주 도는 조회의 rows_read 를 줄이는 인덱스 (코드 배포 전에 적용한다. 미적용이어도 결과는 같고 느릴 뿐이다)

-- 주변 주차장: 위도를 0.01도 띠로 나눠 (띠, 경도 범위) 로 찾는다.
-- 식이 src/server/geo-sql.ts 의 latBandSql 과 글자 그대로 같아야 인덱스를 탄다.
CREATE INDEX IF NOT EXISTS idx_parking_lots_lat_band
  ON parking_lots(CAST(lat * 100 AS INTEGER), lng);

-- 지역 허브의 address LIKE '서울%'. LIKE 는 대소문자를 구분하지 않아 NOCASE 인덱스만 탄다.
CREATE INDEX IF NOT EXISTS idx_parking_lots_address_nocase
  ON parking_lots(address COLLATE NOCASE);

-- UNIQUE 제약이 만든 인덱스와 겹쳐 쓰기 비용만 드는 인덱스
DROP INDEX IF EXISTS idx_session_token;            -- session.token UNIQUE
DROP INDEX IF EXISTS idx_parking_votes_user;       -- UNIQUE(user_id, parking_lot_id)
DROP INDEX IF EXISTS idx_parking_bookmarks_user;   -- UNIQUE(user_id, parking_lot_id)
