# 여행 정산

여행 지출을 입력하면 사람별 부담액과 "누가 누구에게 얼마" 송금 목록을 계산하고,
동선 지도와 함께 읽기 전용 링크로 공유하는 웹앱.

- 입력·정산·저장은 오프라인에서도 동작. 이 PC에서 실행하면 `data` 폴더에, 배포한 주소에서는 그 기기의 브라우저에 저장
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

평소에 쓸 때(공유 링크 만들기만 안 됨):
```powershell
npm run dev
```

경로 계산·공유까지 전부(빌드 후 Cloudflare 로컬 서버, http://localhost:8788):
```powershell
npm run build; npx wrangler pages dev dist --port 8788
```

평소에는 폴더의 **`여행 정산 실행.bat`**을 두 번 누르면 된다. 깃에서 막 받은 폴더라면 처음 한 번 필요한 것을 설치하고
바탕 화면 아이콘과 단축키(Ctrl+Alt+S)까지 만든다(Node.js는 먼저 설치되어 있어야 함).

깃에 올라가지 않아 새 컴퓨터로 직접 옮겨야 하는 것: `data`(여행 기록), `.env.local`(지도 키), `.dev.vars`(경로 계산 키).

아이콘만 다시 만들기:
```powershell
powershell -ExecutionPolicy Bypass -File scripts/make-shortcut.ps1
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

- **첫 화면**: 마지막에 연 여행이 바로 열림. 왼쪽 위 그림을 누르면 나오는 [여행 목록]에서 예전 여행을 열거나 지우고, 새 여행과 백업 불러오기도 거기서. 이름·날짜·일행 수정은 [설정].
- **한 표**: 위는 지출, 아래는 사람별 비용/낸 돈/차액과 보낼 돈. 칸을 눌러 바로 입력하고, 일행 칸을 누르면 참여/빠짐이 바뀜.
- **간단 모드**(당일): 장소·금액·일행만. **상세 모드**(숙박): 일시·분류·개인 비용·메모와 분류별 합계까지. 위쪽 버튼으로 언제든 전환.
- **사람**: 새 여행은 이름 빈칸 6개로 시작. 칸을 눌러 이름을 적고, 더 필요하면 [설정]의 [+ 사람]. 이름을 다시 눌러 [이 사람 빼기]로 취소하면 남은 사람끼리 다시 나눔(직접 냈거나 혼자 쓴 지출이 있으면 낸 사람부터 바꿔야 함). 빈칸은 계산하지 않음.
- **금액**: 비워 두면 항목만 남고, 나중에 채우면 정산에 들어감.
- **낸 사람**: 맨 앞 사람으로 자동 지정. 다른 사람이 냈으면 그 줄의 ⋯에서 바꾸고, 그때만 표에 '낸' 표시가 붙음.
- **분류**: 식사·입장료 같은 분류는 상세 모드의 [분류] 칸에서 고름. 간단 모드에서는 [+ 항목 입력]에 이름과 금액만 적고, 이동비는 표 아래쪽에 따로 묶임.
- **✕**: 항목 삭제(장소 이름을 비워도 됨). **⋯**: 낸 사람, 품목 나누기(일부만 먹은 메뉴), 영수증 사진.
- **칸 너비**: 제목 칸의 오른쪽 경계를 끌어서 조절, 두 번 누르면 처음대로.
- **영수증·여행 사진**: 표 아래에서 [+ 영수증], [+ 여행 사진]으로 여러 장을 한 번에 올림. 지출에 붙인 영수증도 여기 모임. 사진을 눌러 크게 보고 지움. 공유 링크와 백업 파일에도 들어감.
- **+ 이동 경로**: 출발지에서 [+ 목적지]로 들를 곳을 순서대로 추가(6곳까지, '목적지' 글자를 끌어 순서 변경) → [경로 계산](출발지로 돌아오는 길까지 계산. 필요 없으면 [도착] 줄의 ✕) → 유류비·통행료 중 정산에 넣을 것을 체크. 차가 여러 대면 [차량]을 늘리고 차마다 낸 사람을 고름(비용은 한 대 × 대수). 입력 창을 닫거나 설정에 다녀와도 쓰던 내용은 이 브라우저에 남고, [이동 경로 이어 쓰기]로 계속 쓴다.
  오프라인이면 거리·금액을 직접 입력.
- **지도**: 적은 장소의 위치를 자동으로 찾아 경로에 맞게 확대. 다른 곳이 잡히면 장소 칸의 🔍로 바꿈. 핀을 누르면 사진과 금액.
- **공유**: "공유 링크 만들기" → "링크 보내기". 내용을 고친 뒤엔 "최신 내용 반영". "공유 중지"로 링크 삭제.
- **백업**: 화면 아래 "백업 파일 저장" — 브라우저 데이터가 지워질 때를 대비해 여행이 끝나면 한 번 저장.
- **폰과 PC에서 함께 보기**: 왼쪽 위 그림 → [여행 목록]에서 깃허브의 **비공개** 저장소와 연결. 연결하면 기록과 사진을 저절로 맞춤(열 때, 고친 뒤 몇 초 뒤, 다시 볼 때).
  - PC: `.dev.vars`에 `SYNC_REPO=이름/저장소`를 적고 `gh auth login`을 한 뒤(또는 `SYNC_TOKEN=키`) [깃허브에 올리기].
  - 폰: 깃허브에서 그 저장소 하나만, Contents 읽기·쓰기 권한으로 키를 만들어 [깃허브 연결]에 넣음. 키는 그 기기에만 저장됨.
  - 같은 기록을 두 기기에서 따로 고치면 칸별로 합침. 공개 저장소에는 올리지 않음.
- **저장 폴더**: 이 PC에서는 `data/trips`, `data/entries`, `data/photos`에 파일로 저장(git에는 올라가지 않음). 폴더를 통째로 복사해 두면 그대로 백업.
