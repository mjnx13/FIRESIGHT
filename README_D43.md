# FIRESIGHT — D-43 / FE-07 이벤트 검색 및 필터링

기준: frontend_v4.0 + D-33 + D-45. Integration 패치는 선택. 기존 환경변수 및 통신 모듈은 수정하지 않는다.

## 적용
- ZIP 내 src/와 test/를 기존 프로젝트 같은 경로에 복사 (기존 4개 교체, 신규 2개 추가).
- 프로젝트의 별도 CSS 커스텀이 있다면 components.css의 마지막 D-43 블록만 병합한다.
- 서버 미가동 시 기존 .env.local VITE_USE_MOCK=true 유지.

```powershell
node --test test/d43-event-filter.test.mjs
npm.cmd run test:all
npm.cmd run lint
npm.cmd run build
npm.cmd run dev
```
브라우저에서 http://localhost:5173/events 접속 (터미널이 표시한 실제 포트 기준).

## 설계
- 검색 범위: 현재 수신된 경보 목록만. 서버 쿼리/페이지네이션 없음.
- 발생 시각(triggeredAt)을 Asia/Seoul 날짜로 변환, 시작/종료일 포함. 날짜를 한쪽만 입력해도 동작. 날짜 오류는 빈 결과와 구분.
- 유형 FIRE/SMOKE와 lifecycle WARN/CLEARED의 AND 검색. 관리자 확인 여부는 별개. 잘못된 발생 시각은 날짜 조건이 없을 때는 유지.
- prepareEventHistory에서 중복 통합/충돌 UNKNOWN 처리 후 필터링하여 전체 건수는 고유 Alert ID 기준. 최신순 유지. Store 불변.
- 필터는 변경 즉시 반영. 상태 변경 시 결과 자동 재계산. 열린 상세 모달은 검색 결과에서 사라져도 기존 상세 갱신 정책을 유지. 페이지를 떠나 다시 진입하면 필터 초기화.
- EventTable optional filters prop: Overview의 기존 limit 동작 유지. Snapshot 미수신/오류/로딩 시 검색 결과 0으로 오인하지 않음. Stale 결과는 마지막 수신 이력으로 표시.

## 검증
- 기존 109건 → 신규 11건 포함 120건 모두 통과. Integration 전체 패치의 코드와 테스트 포함 시 125건 테스트 (combined.log 참조).
- TypeScript JSX 변환 및 React SSR로 필터 입력/오류 표시/건수/상세 ID/빈 결과/stale/미수신 상태/Overview limit 검증. 실제 브라우저 클릭 및 CSS 렌더 검증은 아님.
- Linux 환경에서 Windows용 node_modules 실행 권한 및 native binding 문제로 oxlint/Vite build 실패. 개발 PC에서 최종 Lint/Build 및 UI 확인 필요.

## 수동 검증
1. 초기 상태에서 전체 유형/상태와 빈 날짜, 전체 고유 경보 건수 확인.
2. 날짜(동일 시작/종료일 포함), 유형, 상태 각각 및 조합 변경.
3. 시작일 > 종료일: 입력 오류/검색 결과 미확정 표시. 초기화 시 전체 복귀.
4. 결과 0건, 실제 빈 목록, 연결 장애 및 로딩 표시 구분.
5. 상세 보기 선택 후 경보 변경 시 모달 갱신 확인. Overview의 경보 수 및 최근 이벤트는 검색에 영향 받지 않음.
6. Backend가 전체 목록 대신 페이지네이션을 적용하면 서버 필터링 계약 재검토.
