-- 전체 주차장을 훑는 집계 결과를 모든 Cloudflare 지점이 함께 쓰게 둔다 (src/server/cache-json.ts 의 sharedJson).
-- Workers Cache API 는 지점마다 따로라 같은 집계를 지점 수만큼 다시 계산한다.
-- 언제든 비워도 된다. 다음 요청이 다시 채운다.
CREATE TABLE IF NOT EXISTS page_cache (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  data_version INTEGER NOT NULL, -- 계산할 때의 마지막 마이그레이션 id. 달라지면 쓰지 않는다
  expires_at INTEGER NOT NULL    -- unix 초
);
