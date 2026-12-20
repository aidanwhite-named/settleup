# 여행 정산 웹앱 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 혼자 입력하는 여행 정산 웹앱(오프라인 입력·정산, 카카오 지도 동선, 자동차 경로 이동비, 읽기 전용 공유 링크)을 만든다.

**Architecture:** Vite로 빌드한 정적 PWA(Preact + TypeScript)가 IndexedDB에 모든 데이터를 저장한다. Cloudflare Pages Functions가 카카오모빌리티 길찾기 중계(`/api/route`)와 공유 스냅샷 저장(`/api/share/:id`, KV)을 맡는다. 정산 계산은 UI와 분리된 순수 함수다.

**Tech Stack:** Node 22, Vite, TypeScript, Preact, Vitest(+jsdom, @testing-library/preact, fake-indexeddb), idb, vite-plugin-pwa, Cloudflare Pages Functions + KV, Wrangler, 카카오 지도 JS SDK(services 라이브러리), 카카오모빌리티 Directions REST API.

**Spec:** `docs/superpowers/specs/2026-12-21-travel-settlement-design.md`

## Global Constraints

- 모든 금액은 정수 원(`number`, `Number.isInteger`)으로 저장·계산한다. 정산 결과 합계는 항상 정확히 총 지출과 같아야 한다.
- 입력·정산·저장은 네트워크 없이 동작해야 한다. 네트워크가 필요한 것은 지도 표시, 장소 검색, 경로 계산, 공유뿐이다.
- 카카오 REST 키는 브라우저 코드에 절대 넣지 않는다(Functions 환경변수 `KAKAO_REST_KEY`). 브라우저에는 JavaScript 키만(`VITE_KAKAO_JS_KEY`, `.env.local`).
- `.env.local`, `.dev.vars`는 `.gitignore`에 넣는다. 키 값은 채팅·커밋에 남기지 않는다.
- 분류는 정확히 4개: `meal`(식사), `ticket`(입장료), `transport`(이동), `etc`(기타).
- 유류비 기본값: 리터당 1,700원, 연비 12km/L(여행별 수정 가능).
- 사진은 저장 시 긴 변 1600px, 공유 스냅샷에서는 긴 변 800px로 줄인다(JPEG 품질 0.8).
- 월 고정 비용이 드는 구성 요소를 넣지 않는다.
- 커밋 메시지 끝에 `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **인원 삭제:** 지출에서 참조 중인 일행을 여행 설정에서 지우려고 할 때 → 삭제를 막고 "○건의 지출에 포함되어 있어 삭제할 수 없습니다"를 보여 준다. (Task 6 테스트)
2. **오프라인에서 [경로 계산]:** 실패해도 입력 중인 내용이 사라지지 않고, "인터넷 연결 후 다시 계산" 안내와 함께 거리·금액 수동 입력 칸이 열린다. (Task 7 테스트)
3. **좌표 없는 장소:** 장소 이름만 입력한 지출은 지도 마커 없이 타임라인에만 나오고, 동선선은 좌표 있는 장소끼리만 이어진다. (Task 9 테스트)
4. **이상한 금액 입력:** 0, 음수, 소수, 빈 값, "12,000"처럼 쉼표가 든 값 → 쉼표는 제거해 받아들이고 나머지는 저장을 막는다. (Task 6 테스트)
5. **브라우저 저장소 정리:** 브라우저가 데이터를 지우지 않도록 앱 시작 시 `navigator.storage.persist()`를 요청하고, 백업을 7일 넘게 안 했으면 정산 탭에 백업 안내를 띄운다. (Task 4 테스트)

---

## File Structure

```
package.json, vite.config.ts, tsconfig.json, index.html, .gitignore, wrangler.toml
src/
  main.tsx                 앱 시작, 라우터
  model/types.ts           Trip, Member, Place, Entry, Item, MoveInfo 타입 + 기본값
  model/validate.ts        parseAmount, validateEntry
  settle/split.ts          splitEven, entryShares
  settle/settle.ts         summarize, minimizeTransfers
  route/fuel.ts            fuelCost
  route/client.ts          fetchRoute (브라우저 → /api/route)
  store/db.ts              IndexedDB 저장소(trips, entries, photos)
  store/backup.ts          exportTrip, importTrip, backupReminderDue
  photo/resize.ts          fitWithin, resizeImage
  map/kakao.ts             SDK 로더, searchPlaces
  map/layout.ts            buildMapModel (마커·선·타임라인 데이터)
  share/snapshot.ts        buildSnapshot
  share/client.ts          publishShare, unpublishShare
  ui/TripList.tsx, ui/TripSettings.tsx, ui/TripDetail.tsx, ui/EntryList.tsx,
  ui/EntryForm.tsx, ui/MoveForm.tsx, ui/SettlementView.tsx, ui/MapView.tsx,
  ui/SharePage.tsx
shared/kakaoRoute.ts       parseKakaoDirections (Functions와 브라우저 공용)
functions/api/route.ts     GET 길찾기 중계
functions/api/share/[id].ts  PUT/DELETE 공유 스냅샷
functions/s/[id].ts        공유 페이지(index.html을 내려 주고 SharePage가 스냅샷 로드)
functions/api/share-data/[id].ts  GET 스냅샷 JSON
tests/ (src 구조를 따라감)
```

---

### Task 1: 프로젝트 뼈대와 데이터 타입

**Files:**
- Create: `package.json`, `vite.config.ts`, `tsconfig.json`, `index.html`, `.gitignore`, `src/main.tsx`, `src/model/types.ts`
- Test: `tests/model/types.test.ts`

**Interfaces:**
- Produces:
  ```ts
  type Category = 'meal' | 'ticket' | 'transport' | 'etc'
  interface Member { id: string; name: string }
  interface Trip { id: string; name: string; startDate: string; endDate: string; // 'YYYY-MM-DD'
    members: Member[]; fuelPricePerL: number; kmPerL: number; createdAt: string; lastBackupAt?: string }
  interface Place { name: string; address?: string; lat?: number; lng?: number }
  interface Item { id: string; name: string; amount: number; participantIds: string[] }
  interface MoveInfo { from: Place; to: Place; waypoints: Place[]; distanceM?: number; durationS?: number;
    tollFare?: number; taxiFare?: number; fuelCost?: number;
    include: { toll: boolean; fuel: boolean; taxi: boolean }; path?: [number, number][] /* [lat,lng] */ }
  interface Entry { id: string; tripId: string; at: string /* 'YYYY-MM-DDTHH:mm' */; place: Place;
    category: Category; amount: number; payerId: string; participantIds: string[]; personal: boolean;
    memo: string; photoIds: string[]; items: Item[]; move?: MoveInfo }
  const CATEGORY_LABEL: Record<Category, string> // 식사/입장료/이동/기타
  function newTrip(name: string, startDate: string, endDate: string, memberNames: string[]): Trip
  function newId(): string // crypto.randomUUID()
  ```

- [ ] **Step 1:** `git init`, `npm create vite@latest . -- --template preact-ts`, then `npm i idb` and `npm i -D vitest jsdom @testing-library/preact fake-indexeddb vite-plugin-pwa wrangler @cloudflare/workers-types`. Add `"test": "vitest run"` script; vitest `environment: 'jsdom'`. `.gitignore` includes `node_modules`, `dist`, `.env.local`, `.dev.vars`, `.wrangler`.
- [ ] **Step 2: Write the failing test**
  ```ts
  test('newTrip sets defaults and member ids', () => {
    const t = newTrip('제주', '2027-01-10', '2027-01-12', ['민수', '지연'])
    expect(t.members.map(m => m.name)).toEqual(['민수', '지연'])
    expect(new Set(t.members.map(m => m.id)).size).toBe(2)
    expect(t.fuelPricePerL).toBe(1700)
    expect(t.kmPerL).toBe(12)
  })
  ```
- [ ] **Step 3:** Run `npm test` → FAIL (newTrip not defined).
- [ ] **Step 4:** Implement `src/model/types.ts` per Interfaces.
- [ ] **Step 5:** Run `npm test` → PASS; `npm run build` → succeeds.
- [ ] **Step 6:** Commit "프로젝트 뼈대와 데이터 타입".

### Task 2: 정산 계산

**Files:**
- Create: `src/settle/split.ts`, `src/settle/settle.ts`
- Test: `tests/settle/split.test.ts`, `tests/settle/settle.test.ts`

**Interfaces:**
- Consumes: `Entry`, `Member` (Task 1)
- Produces:
  ```ts
  function splitEven(amount: number, ids: string[]): Record<string, number>
  function entryShares(e: Entry): Record<string, number> // personal이면 {}
  interface PersonSummary { memberId: string; share: number; paid: number; balance: number /* paid - share */; personal: number }
  function summarize(members: Member[], entries: Entry[]): { people: PersonSummary[]; total: number; byCategory: Record<Category, number> }
  interface Transfer { from: string; to: string; amount: number }
  function minimizeTransfers(people: PersonSummary[]): Transfer[]
  ```

- [ ] **Step 1: Write the failing tests**
  - `splitEven(10000, ['a','b','c'])` → `{a:3334, b:3333, c:3333}` (나머지는 목록 앞쪽부터 1원씩)
  - 품목 나누기: amount 30000, participants [a,b,c], items `[{맥주 9000,[a,b]},{파스타 15000,[a,b,c]}]` → `{a:11500, b:11500, c:7000}` (공통 잔액 6000은 a,b,c 균등)
  - 품목 없는 지출은 `splitEven(amount, participantIds)`와 같다.
  - personal 지출: `entryShares` → `{}`; `summarize`에서 낸 사람의 `personal`에만 더해지고 `share`/`paid`/`total`에는 안 들어간다.
  - `summarize`: 모든 사람 `share` 합 === `total`, `balance` 합 === 0.
  - `minimizeTransfers`: balances a:+20000, b:-5000, c:-15000 → `[{from:'c',to:'a',amount:15000},{from:'b',to:'a',amount:5000}]`
  - `minimizeTransfers`: 모두 0이면 `[]`.
- [ ] **Step 2:** Run `npx vitest run tests/settle` → FAIL.
- [ ] **Step 3:** Implement. `entryShares`: 품목별 `splitEven(item.amount, item.participantIds)` 합산 + `splitEven(amount - Σitems, participantIds)`. `minimizeTransfers`: 채권자(양수)·채무자(음수)를 각각 절댓값 내림차순 정렬, 맨 앞끼리 `min`만큼 송금하고 0이 된 쪽을 빼며 반복.
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit "정산 계산".

### Task 3: 길찾기 응답 해석, 유류비, 중계 함수

**Files:**
- Create: `shared/kakaoRoute.ts`, `src/route/fuel.ts`, `functions/api/route.ts`, `wrangler.toml`
- Test: `tests/route/kakaoRoute.test.ts`, `tests/route/fuel.test.ts`, `tests/functions/route.test.ts`

**Interfaces:**
- Produces:
  ```ts
  interface RouteResult { distanceM: number; durationS: number; tollFare: number; taxiFare: number; path: [number, number][] }
  class RouteError extends Error { code: number }
  function parseKakaoDirections(json: unknown): RouteResult
  function fuelCost(distanceM: number, pricePerL: number, kmPerL: number): number
  // functions/api/route.ts
  onRequestGet(ctx): GET /api/route?origin=lng,lat&destination=lng,lat&waypoints=lng,lat|lng,lat
  ```
- 카카오 요청: `GET https://apis-navi.kakaomobility.com/v1/directions?origin=..&destination=..&waypoints=..&priority=RECOMMEND`, 헤더 `Authorization: KakaoAK ${env.KAKAO_REST_KEY}`. 응답 `routes[0].result_code`(0=성공), `summary.distance`, `summary.duration`, `summary.fare.toll`, `summary.fare.taxi`, `sections[].roads[].vertexes`(`[x(lng), y(lat), ...]` 평탄 배열).

- [ ] **Step 1: Write the failing tests**
  - 고정 응답 JSON(테스트 파일 안 fixture, vertexes `[126.9,37.5,127.0,37.6]`) → `path` `[[37.5,126.9],[37.6,127.0]]`, 거리·시간·요금 그대로.
  - `result_code: 104` → `RouteError`(code 104, message = result_msg).
  - `fuelCost(32000, 1700, 12)` → `4533` (반올림).
  - 중계 함수: `fetch`를 목으로 바꿔 카카오 URL과 `Authorization` 헤더를 검증, 응답이 `RouteResult` JSON. 경유지 6개 이상 → 400. `origin` 없음 → 400.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement. `wrangler.toml`: `pages_build_output_dir = "dist"`, KV 바인딩 `SHARES`.
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit "길찾기 중계와 유류비".

### Task 4: 로컬 저장소와 백업

**Files:**
- Create: `src/store/db.ts`, `src/store/backup.ts`, `src/photo/resize.ts`
- Test: `tests/store/db.test.ts`, `tests/store/backup.test.ts`, `tests/photo/resize.test.ts`

**Interfaces:**
- Produces:
  ```ts
  // db.ts — idb, DB 이름 'settleup', 버전 1, 스토어 trips / entries(index 'byTrip') / photos({id, blob})
  listTrips(): Promise<Trip[]>; getTrip(id): Promise<Trip|undefined>; saveTrip(t: Trip): Promise<void>
  deleteTrip(id): Promise<void> // 해당 entries·photos까지 삭제
  listEntries(tripId): Promise<Entry[]> // at 오름차순
  saveEntry(e: Entry): Promise<void>; deleteEntry(id): Promise<void> // 연결 사진도 삭제
  savePhoto(blob: Blob): Promise<string>; getPhoto(id): Promise<Blob|undefined>
  requestPersistence(): Promise<boolean> // navigator.storage?.persist?.() ?? false
  // backup.ts
  interface BackupFile { version: 1; trip: Trip; entries: Entry[]; photos: Record<string, string /* dataURL */> }
  exportTrip(tripId): Promise<BackupFile>  // trip.lastBackupAt 갱신 저장
  importTrip(file: BackupFile): Promise<string> // 새 id로 복사 저장, 새 tripId 반환
  backupReminderDue(trip: Trip, now: Date): boolean // lastBackupAt 없거나 7일 초과
  // resize.ts
  fitWithin(w: number, h: number, max: number): { w: number; h: number } // 이미 작으면 그대로
  resizeImage(file: Blob, max: number, quality = 0.8): Promise<Blob> // canvas, image/jpeg
  ```

- [ ] **Step 1: Write the failing tests** (fake-indexeddb/auto)
  - trip·entry 저장 후 `listEntries`가 `at` 순서로 반환.
  - `deleteTrip` 후 그 여행의 entries·photos 없음.
  - export → import 왕복 시 entries 수·금액·사진 개수 동일, id는 새것.
  - `backupReminderDue`: lastBackupAt 없음 → true; 6일 전 → false; 8일 전 → true.
  - `fitWithin(4000, 3000, 1600)` → `{w:1600, h:1200}`; `fitWithin(800, 600, 1600)` → `{w:800, h:600}`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit "로컬 저장소와 백업".

### Task 5: 금액·지출 검증

**Files:**
- Create: `src/model/validate.ts`
- Test: `tests/model/validate.test.ts`

**Interfaces:**
- Produces:
  ```ts
  function parseAmount(input: string): number | null // 쉼표·공백·'원' 제거 후 양의 정수만, 아니면 null
  function validateEntry(e: Entry, trip: Trip): string[] // 오류 메시지 목록, 빈 배열이면 통과
  function memberUsage(memberId: string, entries: Entry[]): number // 참조 중인 지출 수
  ```

- [ ] **Step 1: Write the failing tests**
  - `parseAmount('12,000')` → 12000; `'12000원'` → 12000; `'0'`, `'-500'`, `'12.5'`, `''`, `'abc'` → null.
  - `validateEntry` 메시지(정확한 문구):
    - 함께한 사람 없음 → `'함께한 사람을 한 명 이상 선택하세요'`
    - 품목 합계 > 총액 → `'품목 합계(31,000원)가 총액(30,000원)보다 큽니다'`
    - 품목 함께한 사람 없음 → `'품목 "맥주"에 함께한 사람을 선택하세요'`
    - 낸 사람이 일행에 없음 → `'낸 사람을 선택하세요'`
  - `memberUsage`: payerId, participantIds, items[].participantIds 중 하나라도 포함하면 셈.
- [ ] **Step 2–4:** FAIL → implement → PASS.
- [ ] **Step 5:** Commit "입력 검증".

### Task 6: 여행·지출 화면

**Files:**
- Create: `src/main.tsx`(해시 라우터: `#/`, `#/trip/:id/:tab`, `#/trip/:id/settings`), `src/ui/TripList.tsx`, `src/ui/TripSettings.tsx`, `src/ui/TripDetail.tsx`(탭: 지출 / 정산 / 지도), `src/ui/EntryList.tsx`, `src/ui/EntryForm.tsx`, `src/map/kakao.ts`
- Test: `tests/ui/EntryForm.test.tsx`, `tests/ui/TripSettings.test.tsx`

**Interfaces:**
- Consumes: db.ts, validate.ts, resize.ts, types.ts
- Produces:
  ```ts
  // map/kakao.ts
  loadKakao(): Promise<typeof kakao> // VITE_KAKAO_JS_KEY, libraries=services, autoload=false; 오프라인이면 reject
  searchPlaces(query: string): Promise<Place[]> // Places.keywordSearch, 최대 10건
  // EntryForm props
  { trip: Trip; initial?: Entry; onSave(e: Entry): void; onCancel(): void; search?: typeof searchPlaces }
  ```
- 화면: 지출 목록은 날짜별 묶음, 각 줄에 분류 아이콘·장소·금액·낸 사람·(개인) 표시. 폼 필드는 스펙 6.1-3 그대로. 장소 검색 실패 시 입력한 이름만으로 저장 가능. 사진은 `resizeImage(file, 1600)` 후 `savePhoto`. 품목 나누기는 접힌 영역, 펼치면 줄 추가 + "공통 잔액 6,000원" 표시.

- [ ] **Step 1: Write the failing tests** (@testing-library/preact)
  - 품목 합계가 총액보다 크면 저장 버튼 클릭 시 `onSave` 호출 안 되고 Task 5 문구가 보임.
  - 금액에 "12,000" 입력 후 저장 → `onSave`의 `amount === 12000`.
  - 금액 "0" → 저장 안 됨, `'금액을 올바르게 입력하세요'` 보임.
  - `search`가 reject하면 `'장소 검색을 할 수 없어요. 이름만 입력해도 저장됩니다'`가 보이고 이름만으로 저장 가능(좌표 없음).
  - TripSettings: 지출에서 쓰는 일행 삭제 시 `'2건의 지출에 포함되어 있어 삭제할 수 없습니다'`, 삭제 안 됨.
- [ ] **Step 2–4:** FAIL → implement → PASS.
- [ ] **Step 5:** `npm run dev`로 띄워 여행 생성 → 지출 3건 입력 → 새로고침 후 유지되는지 브라우저에서 확인.
- [ ] **Step 6:** Commit "여행·지출 화면".

### Task 7: 이동 입력

**Files:**
- Create: `src/route/client.ts`, `src/ui/MoveForm.tsx`
- Test: `tests/ui/MoveForm.test.tsx`

**Interfaces:**
- Consumes: `RouteResult`, `RouteError`, `fuelCost`, `searchPlaces`
- Produces:
  ```ts
  fetchRoute(from: Place, to: Place, waypoints: Place[]): Promise<RouteResult> // GET /api/route, 좌표 없는 장소가 있으면 RouteError(-1,'좌표가 있는 장소를 선택하세요')
  // MoveForm props: { trip: Trip; entries: Entry[]; initial?: Entry; onSave(e: Entry): void; onCancel(): void; route?: typeof fetchRoute }
  ```
- 저장되는 Entry: `category: 'transport'`, `place: to`, `move` 채움, `amount = (include.toll?toll:0)+(include.fuel?fuel:0)+(include.taxi?taxi:0)` 기본값이되 사용자가 금액을 직접 고치면 그 값. 기본 체크: 유류비+통행료. 출발·도착지는 장소 검색 또는 "이전 장소" 목록(같은 여행 지출의 좌표 있는 장소).

- [ ] **Step 1: Write the failing tests**
  - `route`가 `{distanceM:32000, tollFare:3000, taxiFare:41000, ...}` 반환 → 화면에 "32.0km", 유류비 4,533, 기본 금액 7,533.
  - 택시비 체크로 바꾸면 금액 41,000(유류비·통행료 해제 시).
  - `route`가 `TypeError('Failed to fetch')`로 reject → `'인터넷 연결 후 다시 계산하세요'` 보이고, 입력해 둔 출발·도착지 그대로, 거리·금액 수동 입력 칸이 활성화, 수동 값으로 저장 가능.
  - 경유지 6번째 추가 버튼 비활성.
- [ ] **Step 2–4:** FAIL → implement → PASS.
- [ ] **Step 5:** `.dev.vars`에 `KAKAO_REST_KEY` 넣고 `npx wrangler pages dev -- npm run dev`로 실제 경로 1건 계산 확인.
- [ ] **Step 6:** Commit "이동 입력과 경로 계산".

### Task 8: 정산 화면

**Files:**
- Create: `src/ui/SettlementView.tsx`
- Test: `tests/ui/SettlementView.test.tsx`

**Interfaces:**
- Consumes: `summarize`, `minimizeTransfers`, `backupReminderDue`, `exportTrip`
- Produces: `SettlementView({ trip, entries, readOnly?: boolean })` — Task 10 공유 페이지에서 `readOnly`로 재사용(백업 안내·버튼 숨김).
- 표: 이름 | 쓴 몫 | 낸 돈 | 차액(+받을 돈 / −보낼 돈) | 개인 비용. 그 아래 송금 목록 "민수 → 지연 15,000원", 분류별 합계, 총 지출. 금액은 `toLocaleString('ko-KR')` + '원'.

- [ ] **Step 1: Write the failing tests**
  - Task 2 예시 데이터로 송금 줄 텍스트가 정확히 `'c → a 15,000원'` 형식(이름으로 치환)인지.
  - 송금이 없으면 `'정산할 금액이 없습니다'`.
  - `backupReminderDue`가 true이고 `readOnly`가 아니면 `'백업한 지 7일이 지났어요'` + [백업 파일 저장] 버튼; `readOnly`면 안 보임.
- [ ] **Step 2–4:** FAIL → implement → PASS. 앱 시작 시 `requestPersistence()` 호출도 여기서 `main.tsx`에 연결.
- [ ] **Step 5:** Commit "정산 화면".

### Task 9: 동선 지도와 타임라인

**Files:**
- Create: `src/map/layout.ts`, `src/ui/MapView.tsx`
- Test: `tests/map/layout.test.ts`

**Interfaces:**
- Consumes: `Entry`, `loadKakao`
- Produces:
  ```ts
  interface MapMarker { entryId: string; order: number; lat: number; lng: number; day: number; color: string }
  interface MapLine { day: number; color: string; dashed: boolean; points: [number, number][] }
  interface TimelineItem { entryId: string; order: number | null; day: number; at: string; title: string; amount: number; isMove: boolean }
  function buildMapModel(trip: Trip, entries: Entry[]): { markers: MapMarker[]; lines: MapLine[]; timeline: TimelineItem[] }
  const DAY_COLORS: string[] // 최소 7색, 날짜 순으로 순환
  // MapView props: { trip; entries; photoUrl(id: string): Promise<string>; dayFilter?: number }
  ```
- 규칙: `day` = trip.startDate 기준 1부터. 번호(order)는 좌표 있는 지출만 전체 시간순 1,2,3… 이동 지출은 마커 대신 선: `move.path` 있으면 실선, 없으면 from→to 점선. 이동 기록 없이 연속된 두 마커 사이(같은 날)는 점선 직선. 레이아웃: 넓은 화면은 지도 왼쪽·타임라인 오른쪽, 폭 768px 미만은 지도 위·타임라인 아래. 타임라인 항목 클릭 → `map.panTo` + 카드 펼침(사진 썸네일, 금액, 함께한 사람, 분류); 마커 클릭 → 같은 카드. 날짜 필터 버튼(전체/1일차/…). 지도 로드 실패 시 `'지도를 불러올 수 없어요(오프라인)'` 표시하고 타임라인은 그대로.

- [ ] **Step 1: Write the failing tests**
  - 좌표 없는 지출은 `markers`에 없고 `timeline`에는 `order: null`로 있음.
  - 3건(1일차 2건, 2일차 1건) → order 1,2,3, day 1,1,2, 1일차 마커 사이 점선 1개, 날 넘어가는 구간은 선 없음.
  - path 있는 이동 → 실선 1개, 그 구간에는 점선 추가 안 함.
- [ ] **Step 2–4:** FAIL → implement → PASS.
- [ ] **Step 5:** 브라우저에서 2일치 샘플 여행으로 마커·선·카드·폰 폭 레이아웃 확인.
- [ ] **Step 6:** Commit "동선 지도와 타임라인".

### Task 10: 공유 링크

**Files:**
- Create: `src/share/snapshot.ts`, `src/share/client.ts`, `functions/api/share/[id].ts`, `functions/api/share-data/[id].ts`, `functions/s/[id].ts`, `src/ui/SharePage.tsx`
- Modify: `src/ui/TripDetail.tsx`(상단 [공유] / [공유 중지] 버튼, 링크 복사), `src/model/types.ts`(Trip에 `share?: { id: string; token: string }`)
- Test: `tests/share/snapshot.test.ts`, `tests/functions/share.test.ts`

**Interfaces:**
- Produces:
  ```ts
  interface Snapshot { version: 1; trip: Omit<Trip, 'share' | 'lastBackupAt'>; entries: Entry[]; photos: Record<string, string /* 800px dataURL */>; publishedAt: string }
  buildSnapshot(tripId: string): Promise<Snapshot>
  publishShare(trip: Trip): Promise<string> // 공유 URL; 처음이면 id=newId(), token=newId() 생성해 trip.share에 저장
  unpublishShare(trip: Trip): Promise<void>
  // PUT /api/share/:id  헤더 X-Edit-Token, 본문 Snapshot. KV: `snap:${id}` = JSON, `tok:${id}` = SHA-256(token) hex
  //   tok 없음 → 저장(201); 있고 일치 → 덮어씀(200); 불일치 → 403; 본문 20MB 초과 → 413
  // DELETE /api/share/:id 같은 토큰 검사 → 204
  // GET /api/share-data/:id → Snapshot JSON 또는 404
  // GET /s/:id → dist/index.html 내려 줌(ASSETS); main.tsx는 location.pathname이 /s/ 로 시작하면 SharePage 렌더
  ```
- SharePage: 여행 이름·기간 헤더, `SettlementView readOnly`, `MapView`(photoUrl은 스냅샷 dataURL). 404면 `'공유가 중지되었거나 없는 링크입니다'`.

- [ ] **Step 1: Write the failing tests**
  - `buildSnapshot`: share·lastBackupAt 제외, 사진 dataURL 개수 = 지출 사진 수.
  - 함수(KV는 Map 기반 가짜): 첫 PUT 201 → 같은 토큰 PUT 200 → 다른 토큰 PUT 403 → DELETE 다른 토큰 403 → 같은 토큰 204 → GET share-data 404.
  - 20MB 초과 본문 → 413, 앱에서는 `'사진이 너무 많아 공유할 수 없어요. 사진 일부를 빼고 다시 시도하세요'`.
- [ ] **Step 2–4:** FAIL → implement → PASS.
- [ ] **Step 5:** `wrangler pages dev`(KV 로컬)로 공유 → 시크릿 창에서 링크 열기 → 정산표·지도 보이는지, 공유 중지 후 404 문구 확인.
- [ ] **Step 6:** Commit "공유 링크".

### Task 11: 오프라인(PWA)과 배포

**Files:**
- Modify: `vite.config.ts`(vite-plugin-pwa: `registerType: 'autoUpdate'`, 앱 셸 precache, `/api/*`·카카오 도메인은 캐시 안 함), `index.html`(manifest, 아이콘)
- Create: `public/icon-192.png`, `public/icon-512.png`, `README.md`(키 발급·설정·배포 절차)

- [ ] **Step 1:** `npm run build && npx vite preview` → 브라우저에서 한 번 연 뒤 개발자 도구에서 오프라인 전환 → 새로고침해도 앱이 열리고 지출 추가·정산 동작, 지도 탭은 오프라인 문구 확인.
- [ ] **Step 2:** README에 사용자 절차 작성: 카카오 앱 키(JS 키 → `.env.local`, REST 키 → `wrangler pages secret put KAKAO_REST_KEY`), `wrangler kv namespace create SHARES` 후 `wrangler.toml`에 id 기록, `npm run build && npx wrangler pages deploy dist`, 배포 주소를 카카오 Web 플랫폼 도메인에 추가.
- [ ] **Step 3:** 사용자와 함께 실제 배포 → 폰에서 열어 "홈 화면에 추가" → 비행기 모드에서 지출 입력 확인. 배포 전 스펙 6.6 확인 항목(카카오 길찾기 쿼터와 결과 저장 허용 범위, Cloudflare 무료 한도)을. 경로선 저장이 허용되지 않으면 `move.path`를 저장하지 않고 지도 열 때 다시 계산하도록 바꾼다. 이 내용을 콘솔에서 확인해 사용자에게 보고.
- [ ] **Step 4:** `npm test` 전체 PASS 확인 후 Commit "오프라인 지원과 배포 안내".
