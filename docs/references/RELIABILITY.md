# 운영 점검

- `main`에 병합하면 Cloudflare Workers Builds가 D1 마이그레이션 적용과 배포를 자동으로 실행한다. 명령은 저장소가 아니라 Cloudflare 대시보드의 Worker 빌드 설정에 있다. 마이그레이션을 따로 적용할 필요가 없다.
  - 배포 명령: `npx wrangler d1 migrations apply parking-db --remote && npx wrangler deploy`. 비운영 브랜치용 명령에는 넣지 않는다. PR만 올려도 운영 DB가 바뀐다.
  - `main`에 들어간 커밋이라도 빌드가 시작되지 않을 때가 있다(2026-12-23 문서만 바꾼 커밋 3개, 원인 미확인). 배포가 필요하면 `main` 커밋에 `Workers Builds` 검사가 생겼는지 확인한다.
  - 마이그레이션을 `d1 execute`로 직접 실행했다면 `d1_migrations`에도 파일 이름을 기록한다. 기록이 없으면 다음 배포가 같은 파일을 다시 실행한다. 2026-12-23에 이렇게 빠져 있던 23개(0036~0056, 0058, 0059)를 스키마와 대조해 기록했다.
- 배포 전 `bun --bun run test`와 `bun --bun run build`를 실행한다.
- 배포 후 지도 검색과 주차장 상세를 열어 기본정보, 저장된 요약, 리뷰를 확인한다.
- 쉬움 점수가 리뷰 등록·삭제를 따라가지 않으면 Worker 로그에서 `score-recompute-queue` 오류와 재시도를 확인한다.
- D1에서 데이터를 삭제하는 마이그레이션은 적용 전 Time Travel 복구 지점과 보존 대상 건수를 확보한다. 적용 후 건수와 `PRAGMA foreign_key_check` 결과를 대조한다.
- 이전 마이그레이션이 운영 이력에 미적용으로 표시되면 실제 스키마와 대조한 뒤 이번 배포에 필요한 파일만 적용한다.

## D1 읽기 사용량

- 전체 주차장(약 5.4만 행)을 훑는 집계는 `sharedJson`(`src/server/cache-json.ts`)으로 감싼다. 결과를 D1 `page_cache`에 하루(반값여행은 일주일) 두고 모든 Cloudflare 지점이 함께 쓴다. `cachedJson`은 지점마다 따로 계산하므로 읽는 행이 적은 조회에만 쓴다.
- 마이그레이션이 적용되면 공용 캐시는 자동으로 무효가 되고, 지점 캐시 때문에 최대 1시간 뒤 반영된다. `d1 execute`로 데이터를 직접 고쳤다면 `DELETE FROM page_cache;`를 함께 실행한다.
- 2026-12-28 실측(조회 1회): 주차장 상세 40~400행, `/wiki/all` 17.9만, `/wiki` 순위 22.4만, 서울 허브 약 2.7만, `/near` 목차 4.2만, 결과가 없는 이름 검색 5.4만.

## 목적지 주변 주차장 다시 계산

`/near` 페이지의 목록은 `destination_lots`에 미리 계산해 둔 값이다. 주차장을 대량으로 추가·병합·삭제하거나 좌표를 고친 뒤에는 다시 계산한다. 하지 않으면 새 주차장이 역 페이지에 나오지 않는다 (2026-09-04에 추가한 약 15,800곳이 12월까지 빠져 있었다).

1. `bun scripts/near/recompute-destination-lots.ts --out=/tmp/destination-lots.sql`: 운영 D1을 읽어(약 7만 행) 바뀐 행만 SQL로 만든다. 가이드가 가리키는 주차장이 반경 1km를 벗어나면 SQL을 만들지 않고 멈추므로, 가이드 본문을 먼저 고친다.
2. `npx wrangler d1 execute parking-db --remote --file=/tmp/destination-lots.sql`
3. 이 SQL은 공용 캐시(`page_cache`)도 비운다. 화면에는 지점 캐시 때문에 최대 1시간 옛 값이 남을 수 있다. 바로 바꾸려면 `destination-lots-v1`, `destination-directory-v2` 캐시 키의 버전을 올려 배포한다.

## 주차장 사이트맵

- 제출 주소는 `https://easy-parking.xyz/sitemap-pages.xml` 하나다(`/sitemap.xml`은 호환성을 위해 동일한 XML로 응답). 2026-12-13에는 홈에 직접 연결한 공식 안내 10곳과 이용자 후기 기반 안내 11곳으로 시작했다. 2026-12-20에 홈, 전체 목록, 지역 허브, 목적지 페이지(`/near/…`)를 다시 넣었다. 2026-12-21에 핵심 목적지 주차 가이드 목록(`/guides`)과 가이드 13편(`/guides/…`)을 추가했다. 목적지 주소는 작은 `destinations` 테이블 한 번 조회로 만들고, 조회가 실패해도 나머지 주소로 응답한다. 주차장 상세페이지는 공식 안내, 방문 전 확인할 점, 실사용자 리뷰, 저장된 요약·큐레이션 문구가 있는 경우에만 `index, follow`를 허용하고 순수 공공데이터 상세는 `noindex, follow`로 유지한다.
- 2026-12-29부터 색인을 허용한 상세(약 7,700곳)를 모두 싣는다. 후기·요약이 있는 곳, 요금·운영시간·면수·전화번호를 모두 아는 곳, 검색 유입이 확인된 곳(`src/lib/search-traffic-lots.ts`)이다. 전화번호만 모르는 약 5,300곳은 비교군으로 noindex를 유지한다. 색인 판정(`shouldIndexParkingDetail`)과 사이트맵 후보(`SITEMAP_LOT_SQL`)는 함께 바꾼다. 후보 조회는 한 번에 약 13만 행을 읽어 `sharedJson`으로 하루 동안 공유하고, 실패하면 이 상세와 시군구 페이지만 빠진다.
- 2027-01-02부터 색인 대상 상세는 모두 시군구 페이지(`/wiki/region/<지역>/<시군구>`)에서 잇는다. 세종처럼 주소에 시군구가 없는 곳은 지역 허브에서 바로 잇는다. 목록은 사이트맵과 같은 `loadIndexableLots`(`src/server/indexable-lots.ts`)를 쓴다. 대상이 5곳 이상인 시군구만 색인을 허용하고 사이트맵에 싣는다. 주소가 잘못돼 지역을 알 수 없는 상세는 어느 목록에도 나오지 않는다.
- 주차장 이름 변경, 병합, 후기 삭제 시 [공식 안내](../../src/lib/verified-parking-guides.ts)와 [방문 전 확인할 점](../../src/lib/parking-visit-checks.ts)도 점검한다. 새 후보는 실제 요금과 이용 조건을 확인하거나 운영시간·면수·요금표와 구체적인 이용 후기를 함께 검토한다. 본문을 수정한 날에만 해당 항목의 `contentUpdatedAt`을 바꾼다.
- 배포 후 `/admin/tools`에서 XML을 검사한다. 각 주소가 리디렉션 없이 200으로 열리고, 초기 HTML의 대표 주소가 일치하며, 색인 허용과 안내 본문이 보이는지 확인한다.
- 색인 상태는 GitHub Actions의 "Search Console 색인 상태 점검"(매주 월·목 09:00 KST 자동 실행, 수동 실행도 가능)이 유형별(허브, 목적지, 주차장 상세) 색인 비율을 추정해 "색인 상태 점검 로그" 이슈에 댓글로 남긴다. URL 검사 API는 하루 약 2,000회가 한도라서 전부 검사하지 않는다. 검색 성과 API로 최근 28일에 노출된 URL을 색인된 것으로 세고, 노출이 없는 URL에서만 유형당 표본(기본 40개)을 뽑아 검사한다. 표본은 주마다 다음 구간으로 옮긴다. 결과의 색인 수와 비율은 추정치다. 인증은 속성 소유자 계정의 OAuth 리프레시 토큰을 쓴다. 로컬에서 `node scripts/gsc-oauth-token.mjs <OAuth 클라이언트 JSON>`을 한 번 실행해 만든 값을 Infisical에서 저장소 시크릿 `GSC_OAUTH_JSON`으로 동기화한다. OAuth 동의 화면이 "테스트" 상태면 토큰이 7일 뒤 만료되므로 "프로덕션"으로 게시해 둔다. 서비스 계정 키(`GSC_SERVICE_ACCOUNT_JSON`)는 그 계정을 Search Console 속성 사용자로 추가할 수 있을 때만 대신 쓸 수 있다. 스크립트는 `scripts/gsc-index-status.mjs`다.
- 방문 많은 주차장 순위는 GitHub Actions의 "GA4 방문 많은 주차장 순위"를 수동으로 실행해 이슈에 남긴다. 저장소가 공개라서 조회 수는 로그·요약·이슈 어디에도 쓰지 않는다. 인증은 색인 점검과 분리한 `GA4_OAUTH_JSON`을 쓴다. 준비와 실행 순서는 [별도 문서](ga4-top-lots.md)에 있다.
- 제출 후 2주와 4주에 Google Search Console에서 사이트맵을 기준으로 마지막 읽은 날짜, 발견 URL 수, 재수집 날짜와 색인된 상세 수를 구분해 기록한다. 네이버에서는 같은 상세 주소를 개별 검사한다. 파일 수신이 실패하면 응답·접근 제한부터, 재수집 후에도 제외되면 대표 주소와 본문의 중복·유용성부터 확인한다.
- Bing·네이버 등 IndexNow 참여 검색엔진 알림은 루트 키 파일(`public/<32자리-hex>.txt`, 선택적으로 Worker `INDEXNOW_KEY` 환경변수로 오버라이드)과 `scripts/indexnow-submit.mjs`, GitHub Actions `IndexNow 검색엔진 알림`(`.github/workflows/indexnow-submit.yml`)으로 처리한다. `main` 푸시 시 콘텐츠/사이트맵 관련 파일 변경분은 최근 3일 `lastmod` URL을 자동 전송하며, 수동 실행(`mode: sitemap_all`)으로 전체 사이트맵을 일괄 제출할 수 있다. 구글은 IndexNow를 지원하지 않으므로 XML 사이트맵과 GSC 점검을 병행한다.
