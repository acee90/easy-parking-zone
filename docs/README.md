# 쉬운주차 문서

- [서비스 정책](product-specs/PRODUCT_SENSE.md)
- [아키텍처와 데이터 흐름](references/ARCHITECTURE.md)
- [쉬움 점수와 리뷰 재계산](references/scoring-recompute.md)
- [기본정보 보강](references/basic-info-enrichment-strategy.md)과 [이용자 제보](references/lot-field-edits.md)
- [운영](references/RELIABILITY.md), [보안](references/SECURITY.md), [리뷰 기준](references/REVIEW.md), [검증 명령](references/QUALITY_SCORE.md)
- [방문 많은 주차장 순위(GA4)](references/ga4-top-lots.md)
- [화면 설계](design-docs/surface-rules.md)와 [개발 계획](exec-plans)

## 데이터 정책 변경 기록

2026년 12월, 외부 후기 수집을 종료했다. [마이그레이션 0060](../migrations/0060_retire_review_crawling.sql)으로 원본, 매칭 결과, 수집 큐 등 관련 테이블 15개를 제거했다. 주차장 기본정보, 기존 주차장별 AI 요약과 이용 팁, 이용자가 직접 작성한 리뷰를 보존했다. 쉬움 점수는 주차장 구조와 이용자 리뷰로 재계산한다.

완료된 개발 기록의 상세 내용은 Git 이력에서 확인할 수 있다.
