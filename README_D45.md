# FIRESIGHT — D-45 코드 정리

기준: frontend_v4.0 + D-33 패치. Integration 패치는 선택이며 환경변수와 통신 모듈은 변경하지 않음.

## 적용 방법
1. 기존 프로젝트에 D-33 패치를 먼저 적용한 상태인지 확인한다. D-33 없이 MonitoringService.js만 교체하면 reducer와 호환되지 않는다.
2. 이 ZIP의 src/ 및 test/를 프로젝트 같은 경로에 복사한다 (src 4개 교체, test 1개 신규).
3. **src/hooks/useMonitoringBootstrap.js를 직접 삭제한다.** ZIP 덮어쓰기만으로 삭제되지 않는다. 파일이 이미 없으면 생략한다.
4. `.env.local`의 Mock 설정을 유지한다. 서버 미실행 시 VITE_USE_MOCK=true.

PowerShell (프로젝트 루트):

```powershell
Remove-Item src/hooks/useMonitoringBootstrap.js -ErrorAction SilentlyContinue
node --test test/d45-cleanup.test.mjs
npm.cmd run test:all
npm.cmd run lint
npm.cmd run build
```

## 변경점
- MonitoringService.js: TRACE 로그 10개와 debugger 1개 제거. 기존 경보 보존/재조회/순서 역전 방지 및 오류 dispatch 유지. WS 초기화 실패 경고 유지.
- monitoringData.js: TRACE 로그 2개 제거. 데이터 변환 및 API 호출 동작 유지.
- 미사용 Hook 삭제. MonitoringContext.jsx의 기존 초기화/해제 구조 유지.
- App.jsx: import.meta.env.DEV가 true일 때만 lazy import 및 /core-test 등록. production에서는 기존 wildcard가 /overview로 리다이렉트.
- CoreIntegrationTest.jsx: 별도 DEV 가드. production에서는 진단용 context를 읽지 않고 Navigate 반환. 일반 UI 및 API 변경 없음.
- d45-cleanup.test.mjs: 소스 정리/참조/개발 경로 계약 3건 및 invalid snapshot 상태 보존 동작 1건.

## 검증 결과
- D-33 적용 기준 105/105 -> 109/109; Integration까지 적용한 경우 114/114.
- 추가로 JSX를 TypeScript로 변환하고 DEV 플래그를 모의 설정하여 실제 React Router의 createRoutesFromElements/matchRoutes로 라우팅 구조를 검사했다 (페이지 컴포넌트는 스텁; 실제 브라우저/빌드가 아님). DEV=true: /core-test, false: wildcard -> /overview. 5개 일반 경로 유지.
- Lint/Build 실행은 Windows 네이티브 모듈만 포함된 첨부 node_modules에서 Linux oxlint/rolldown 바인딩을 찾지 못해 실패. 코드 Lint 통과 및 production bundle 제외는 아직 확정할 수 없음.

## 개발 PC에서 추가 확인
- npm.cmd run dev: /core-test 접속 가능, 5개 페이지 확인.
- npm.cmd run build 성공 후 npm.cmd run preview: 표시된 포트(기본 4173)의 /core-test가 /overview로 리다이렉트되는지 확인.
- 새로 생성된 dist/assets에서 진단 페이지 문자열 및 청크가 없는지 확인 (기존 dist 사용 금지):
  Get-ChildItem dist/assets -File | Select-String -SimpleMatch 'FIRESIGHT Core Integration Test'
  Get-ChildItem dist/assets -File | Where-Object Name -like '*CoreIntegrationTest*'
  위 두 명령 모두 출력 없음이 기대 결과.
- 실제 Backend 연동 검증은 별도 진행. DEV 모드는 인증 기능이 아니므로 개발 서버를 외부에 공개하지 않는다.
