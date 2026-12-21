# 여행 정산

여행 지출을 입력하면 사람별 부담액과 "누가 누구에게 얼마" 송금 목록을 계산하고,
동선 지도와 함께 읽기 전용 링크로 공유하는 웹앱.

- 입력·정산·저장은 오프라인에서도 동작(데이터는 이 기기의 브라우저에만 저장)
- 지도·장소 검색: 카카오 지도 / 자동차 경로: 카카오모빌리티
- 공유 링크·길찾기 중계: Cloudflare Pages + Functions + KV (무료 플랜)

설계: `docs/superpowers/specs/2026-12-21-travel-settlement-design.md`

## 1. 키 준비 (한 번만)

### 카카오 디벨로퍼스 (https://developers.kakao.com)
1. 내 애플리케이션 → 애플리케이션 추가
2. [앱] → [플랫폼 키] → JavaScript 키의 JavaScript SDK 도메인에 `http://localhost:5173`, `http://localhost:8788` 추가
   (배포 주소 `https://settleup-313.pages.dev`도 추가)
3. [카카오맵] → [사용 설정] → 상태를 ON
4. [앱] → [플랫폼 키]에서 **JavaScript 키**와 **REST API 키**를 확인
5. 자동차 길찾기는 같은 REST API 키로 별도 신청 없이 사용(개인·비상업, 하루 10,000건 무료 — https://developers.kakaomobility.com/price/)

### 키 넣기 (채팅이나 git에 올리지 말 것 — 두 파일 모두 .gitignore에 있음)
- `.env.local` (브라우저용 JavaScript 키)
  ```
  VITE_KAKAO_JS_KEY=여기에_JavaScript_키
  ```
- `.dev.vars` (로컬 서버용 REST 키)
  ```
  KAKAO_REST_KEY=여기에_REST_API_키
  ```

## 2. 로컬에서 실행

```powershell
npm install
npm test
```

화면만 볼 때(경로 계산·공유는 안 됨):
```powershell
npm run dev
```

경로 계산·공유까지 전부(빌드 후 Cloudflare 로컬 서버, http://localhost:8788):
```powershell
npm run build; npx wrangler pages dev dist --port 8788
```

## 3. 배포 (Cloudflare 무료 계정)

```powershell
npx wrangler login
```
```powershell
npx wrangler kv namespace create SHARES
```
출력된 `id`를 `wrangler.toml`의 `REPLACE_WITH_KV_ID` 자리에 넣는다.

```powershell
npx wrangler pages project create settleup
```
```powershell
npx wrangler pages secret put KAKAO_REST_KEY --project-name settleup
```
```powershell
npm run build; npx wrangler pages deploy dist --project-name settleup
```

배포 주소(`https://settleup.pages.dev` 등)를 카카오 Web 플랫폼 도메인에 추가한다.
폰에서 주소를 열고 "홈 화면에 추가"하면 앱처럼 쓰고 오프라인에서도 열린다.

## 4. 쓰는 법

- **지출**: 장소·분류·금액·낸 사람·함께한 사람. "품목 나누기"로 일부만 먹은 메뉴를 따로 나눔.
  "개인 비용"은 기록·지도에만 남고 정산에서 빠짐.
- **이동**: 출발지·도착지(경유지 5개까지) → [경로 계산] → 유류비·통행료·택시비 중 정산에 넣을 것을 체크.
  오프라인이면 거리·금액을 직접 입력.
- **정산**: 사람별 쓴 몫/낸 돈/차액, 최소 송금 목록.
- **지도**: 방문 순서 번호 + 날짜별 색 동선, 타임라인을 누르면 사진과 금액 카드.
- **공유**: "공유 링크 만들기" → "링크 보내기". 내용을 고친 뒤엔 "최신 내용 반영". "공유 중지"로 링크 삭제.
- **백업**: 정산 탭의 "백업 파일 저장" — 브라우저 데이터가 지워질 때를 대비해 여행이 끝나면 한 번 저장.
