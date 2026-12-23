---
version: 1
slug: "src-routes-wiki-slug-index-tsx"
primary_target: "src/routes/wiki/$slug.index.tsx"
related_targets: []
---

# 주차장 상세 (/wiki/$slug)

- Scope: 주차장 상세 한 화면. 역(/near)·가이드·홈에서 확정한 시각 언어를 그대로 잇는다.
- Mode: Operate. Audience: 출발 전 휴대폰(390px)으로 보는 초보운전자, 대부분 검색으로 첫 방문.
- Job: "내가 여기 들어가서 댈 수 있나, 얼마인가"를 정하고 길찾기를 누른다. 다녀온 사람은 별점을 남긴다.
- Constraints: 시간 선택 없음, 모르는 값은 비워 둠, 출처 표시, 점수 숫자는 리뷰 3건부터, 리뷰 작성은 상단.

## Direction contract

- **THESIS:** 상세페이지는 정보 목록이 아니라 "가도 되나"를 정하는 순서다. 같은 크기 지표 칸을 늘어놓는 주차장 사이트의 기본형을 거부한다.
- **OWN-WORLD:** 흰 시트와 1px 선, 잉크색 큰 숫자, 파랑은 누르는 것에만. 카드·그림자 없음. 화면 폭을 채운 지도, 황토색 아이콘 표지, 옅은 파랑 요금 구역이 글 사이의 리듬을 만든다.
- **STORY:** 얼마인가 → 길찾기 → 들어가는 길은 어떤가(지도·로드뷰·주의점) → 다녀온 사람은 어땠나 → 오래 두면 얼마인가 → 다른 데는.
- **FIRST VIEWPORT:** 이름, 가장 큰 1시간 요금, 나란한 운영시간·주차면, 48px 길찾기, 난이도 한 문장과 별점.
- **FORM:** 기존 화면의 연장이라 구조 추첨을 하지 않음 (기록할 추첨 번호 없음)
- **FINISH:** "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"
