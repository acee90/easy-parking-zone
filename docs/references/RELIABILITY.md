# 운영 점검

- 배포 전 `bun --bun run test`와 `bun --bun run build`를 실행한다.
- 배포 후 지도 검색과 주차장 상세를 열어 기본정보, 저장된 요약, 리뷰를 확인한다.
- 쉬움 점수가 리뷰 등록·삭제를 따라가지 않으면 Worker 로그에서 `score-recompute-queue` 오류와 재시도를 확인한다.
- D1에서 데이터를 삭제하는 마이그레이션은 적용 전 Time Travel 복구 지점과 보존 대상 건수를 확보한다. 적용 후 건수와 `PRAGMA foreign_key_check` 결과를 대조한다.
- 이전 마이그레이션이 운영 이력에 미적용으로 표시되면 실제 스키마와 대조한 뒤 이번 배포에 필요한 파일만 적용한다.

## 주차장 사이트맵

- 제출 주소는 `https://easy-parking.xyz/sitemap.xml` 하나다. 2026-12-13에는 홈에 직접 연결한 공식 안내 10곳과 이용자 후기 기반 안내 11곳으로 시작했다. 목록에서 빠진 페이지의 열람과 색인 허용 기준은 그대로 유지한다.
- 사이트맵은 D1 조회 없이 응답한다. 주차장 이름 변경, 병합, 후기 삭제 시 [공식 안내](../../src/lib/verified-parking-guides.ts)와 [방문 전 확인할 점](../../src/lib/parking-visit-checks.ts)도 점검한다. 새 후보는 실제 요금과 이용 조건을 확인하거나 운영시간·면수·요금표와 구체적인 이용 후기를 함께 검토한다. 본문을 수정한 날에만 해당 항목의 `contentUpdatedAt`을 바꾼다.
- 배포 후 `/admin/tools`에서 XML을 검사한다. 각 주소가 리디렉션 없이 200으로 열리고, 초기 HTML의 대표 주소가 일치하며, 색인 허용과 안내 본문이 보이는지 확인한다.
- 색인 상태는 GitHub Actions의 "Search Console 색인 상태 점검"(수동 실행)이 URL 검사 API로 읽어 "색인 상태 점검 로그" 이슈에 댓글로 남긴다. 인증은 속성 소유자 계정의 OAuth 리프레시 토큰을 쓴다. 로컬에서 `node scripts/gsc-oauth-token.mjs <OAuth 클라이언트 JSON>`을 한 번 실행해 만든 값을 Infisical에서 저장소 시크릿 `GSC_OAUTH_JSON`으로 동기화한다. OAuth 동의 화면이 "테스트" 상태면 토큰이 7일 뒤 만료되므로 "프로덕션"으로 게시해 둔다. 서비스 계정 키(`GSC_SERVICE_ACCOUNT_JSON`)는 그 계정을 Search Console 속성 사용자로 추가할 수 있을 때만 대신 쓸 수 있다. 스크립트는 `scripts/gsc-index-status.mjs`다.
- 제출 후 2주와 4주에 Google Search Console에서 사이트맵을 기준으로 마지막 읽은 날짜, 발견 URL 수, 재수집 날짜와 색인된 상세 수를 구분해 기록한다. 네이버에서는 같은 상세 주소를 개별 검사한다. 파일 수신이 실패하면 응답·접근 제한부터, 재수집 후에도 제외되면 대표 주소와 본문의 중복·유용성부터 확인한다.
