# 쉬운주차 (쉽주)

> 초보운전자를 위한 전국 주차장 난이도 지도 서비스

주차장의 난이도를 한눈에 파악할 수 있는 지도 서비스입니다. 주차장 구조와 이용자 리뷰를 바탕으로 쉬움 점수를 산출합니다.

**Live**: [https://easy-parking.xyz](https://easy-parking.xyz)

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Framework | TanStack Start (SSR) |
| Frontend | React + Tailwind CSS v4 + shadcn/ui |
| Map | Naver Maps (react-naver-maps) |
| Database | Cloudflare D1 (SQLite) |
| Deployment | Cloudflare Workers |
| Testing | Vitest + Testing Library |

## 데이터와 문서

공공데이터와 공식 안내를 바탕으로 주차장 기본정보를 제공하며, 상세페이지에서 이용자 리뷰와 저장된 AI 요약을 볼 수 있습니다. [개발·운영 문서](docs/README.md)

## Getting Started

```bash
# 의존성 설치
bun install

# 환경변수 설정
cp .env.example .env
# .env 파일에 API 키 입력

# 개발 서버
bun --bun run dev

# 빌드
bun --bun run build

# 배포
bun run deploy
```

## Difficulty Rating

높은 점수 = 초보자에게 쉬운 주차장.

| Score | Icon | Label | 설명 |
|-------|------|-------|------|
| 4.0-5.0 | 😊 | 초보 추천 | 넓고 여유로움 |
| 2.5-3.9 | 🙂 | 보통 | 약간의 주의 필요 |
| 1.5-2.4 | 💀 | 주의 | 좁거나 복잡함 |
| 1.0-1.4 | 💀💀 | 초보 비추 | 매우 좁거나 기계식 |
