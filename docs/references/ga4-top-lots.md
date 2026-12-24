# 방문 많은 주차장 순위 (GA4)

GA4에서 조회가 많은 주차장 상세페이지를 읽어 순위를 만든다. 직접 확인할 주차장을 고를 때 쓴다.

## 무엇이 어디에 나오나

| 내용 | 나오는 곳 | 공개 여부 |
|---|---|---|
| 최근 90일 조회 순위 30곳 (순위, 이름, id, 링크) | "방문 많은 주차장 순위" 이슈의 댓글 | 공개 |
| 주차장별 조회 수, 9월부터의 월별 방문, 별점 요청이 뜬 횟수와 별점을 남긴 횟수 | 내 PC에서 `--detail`로 실행한 화면 | 비공개 |

저장소가 공개라서 GitHub Actions의 로그·요약·이슈는 누구나 볼 수 있다. 그래서 GitHub에서는 순위만 남기고 숫자를 쓰지 않는다. `--detail`은 GitHub Actions에서 실행되지 않는다.

## 처음 한 번 준비

등록할 값은 시크릿 `GA4_OAUTH_JSON` 하나다. 허용하는 권한은 Google Analytics 읽기(`analytics.readonly`)뿐이다. 값은 채팅, 이슈, 커밋에 붙이지 않는다.

1. 구글 클라우드에서 색인 점검에 쓴 프로젝트를 고르고 [Google Analytics Data API](https://console.cloud.google.com/apis/library/analyticsdata.googleapis.com)를 **사용 설정**한다.
2. 같은 프로젝트의 [대상](https://console.cloud.google.com/auth/audience) 화면에서 게시 상태가 **프로덕션**인지 본다. "테스트"면 값이 7일 뒤 만료되므로 앱을 게시한다.
3. 색인 점검 때 받은 "데스크톱 앱" OAuth 클라이언트 JSON이 남아 있으면 그대로 쓴다. 지웠으면 [클라이언트](https://console.cloud.google.com/auth/clients) 화면에서 **데스크톱 앱** 클라이언트를 새로 만들고 JSON을 내려받는다. 구글은 비밀번호를 만들 때 한 번만 보여 주므로 예전 것은 다시 받을 수 없다. 기존 클라이언트는 색인 점검이 쓰고 있으니 지우지 않는다.
4. PC의 저장소 폴더에서 `main`을 최신으로 받고 아래 명령을 실행한다. 브라우저가 열리면 쉬운주차장 GA4를 볼 수 있는 구글 계정으로 허용한다. "확인되지 않은 앱" 경고가 나오면 직접 만든 앱인지 이름을 보고 고급 메뉴에서 계속한다.

   ```sh
   node scripts/gsc-oauth-token.mjs <내려받은 JSON 경로> --ga4
   ```

   "확인: 동의한 계정이 GA4 속성 527471441를 볼 수 있습니다."가 나오면 된다. "주의:"가 나오면 적힌 대로 고치고 다시 실행한다.
5. 클립보드에 복사된 값을 `GSC_OAUTH_JSON`을 넣어 둔 곳(Infisical)에 `GA4_OAUTH_JSON`이라는 이름으로 넣고, 저장소 시크릿에 동기화됐는지 본다. 기존 `GSC_OAUTH_JSON`은 바꾸지 않는다.
6. 숫자도 볼 거라면 클립보드를 비우기 전에 아래 "숫자 보기"를 실행한다. 끝나면 클립보드를 비우고 JSON 파일을 지운다.

속성 번호 `527471441`은 2026년 9월에 GA4를 읽을 때 쓴 값이며 코드에 기본값으로 들어 있어 따로 넣지 않는다. 다르면 GA의 관리 > 속성 세부정보에서 번호를 확인해 `scripts/ga4-top-lots.mjs`의 `DEFAULT_PROPERTY_ID`를 고친다.

## 순위 만들기

GitHub의 Actions에서 "GA4 방문 많은 주차장 순위"를 열고 **Run workflow**를 누른다. 기간과 개수는 바꿀 수 있다. 자동 예약은 없다.

## 숫자 보기

발급한 값이 클립보드에 있을 때 PC의 저장소 폴더에서 실행한다. 숫자는 그 화면에만 나온다.

Windows PowerShell:

```powershell
$env:GA4_OAUTH_JSON = Get-Clipboard -Raw; node scripts/ga4-top-lots.mjs --detail; Remove-Item Env:GA4_OAUTH_JSON
```

macOS:

```sh
GA4_OAUTH_JSON="$(pbpaste)" node scripts/ga4-top-lots.mjs --detail
```

## 순위를 읽을 때

- 순위는 상세페이지 조회 수(`screenPageViews`) 기준이다. 주차장의 후기 하위 페이지, 목록, 지역 페이지는 세지 않는다.
- 이름이 바뀌어 주소가 여러 개인 주차장은 id로 합친다.
- 광고 차단이나 측정 거부로 빠진 방문은 들어 있지 않다.

## 시크릿을 나눈 이유

`GSC_OAUTH_JSON`을 두 권한짜리로 바꾸면 발급을 잘못했을 때 색인 점검까지 멈춘다. 값을 나누면 색인 점검은 지금 값 그대로 돌고, GA를 볼 수 있는 계정이 Search Console 소유자와 달라도 된다.
