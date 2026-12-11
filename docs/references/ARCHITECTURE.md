# 아키텍처

TanStack Start가 React 화면과 서버 함수의 SSR을 담당한다. Cloudflare Workers가 요청을 처리하며, Cloudflare D1에 주차장과 이용자 데이터를 저장한다.

| 경로 | 역할 |
| --- | --- |
| `src/routes/` | 지도, 주차장 위키, 목적지, 관리자 화면의 라우팅 |
| `src/components/` | 지도 마커, 상세페이지, 리뷰와 제보 화면 |
| `src/server/` | 주차장 조회, 인증된 변경 작업, 큐 소비, 사이트맵 |
| `src/db/`, `migrations/` | D1 스키마, 바인딩, 마이그레이션 |

`parking_lots`에 이름·좌표·요금·운영시간 등 기본정보를 저장한다. `user_reviews`는 이용자 리뷰를, `parking_lot_stats`는 쉬움 점수와 기존 AI 요약·이용 팁을 제공한다. `lot_field_edits`에 기록된 제보는 상태와 출처를 기준으로 상세 조회에 병합한다.

리뷰 등록·삭제는 `score-recompute-queue`로 해당 주차장의 [쉬움 점수](scoring-recompute.md)를 갱신한다. 위키 상세와 사이트맵은 각 화면에서 필요한 기본정보, 리뷰, 요약 및 제보 검증 상태를 조회한다.
