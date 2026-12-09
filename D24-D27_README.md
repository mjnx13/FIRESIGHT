# FIRESIGHT Frontend v3.3 · D-24~D-27

기준: frontend_v3.2.zip. 기존 D-18~D-23, Backend Endpoint, REST Schema 및 라이브 HEALTH→REST 구조 유지. 별도 라이브러리 추가 없음.

## 적용
- 전체 소스 ZIP: 별도 폴더에서 압축 해제 후 기존 `.env`, `.env.local`을 복사하거나 `.env.example`을 참고하여 설정. `npm.cmd ci` → `npm.cmd run dev`.
- 변경 파일 ZIP: 기존 frontend 폴더를 백업한 뒤 ZIP 내부 파일을 package.json이 있는 기존 폴더에 상대 경로 그대로 덮어쓰기. `.env`, `.env.local`, `.git`, `node_modules`, `dist`는 ZIP에 포함하지 않았으므로 보존됨. 의존성 변경 없음.
- `npm.cmd run test:d24-d27` / `npm.cmd run test:all` / `npm.cmd run build`.

## 작업 내용
- D-24: CAMERA_ERROR, AI_ERROR, DEVICE_ERROR, OFFLINE, HEARTBEAT_DELAY, NO_HEARTBEAT, UNKNOWN 등 개별 배지와 설명. Backend OFFLINE과 Frontend 지연 경고는 별개. 기존 7종 공통 UI 상태 enum 유지.
- D-25: 공통 REST 수동 재조회, WebSocket 즉시 재연결(자동 재시도 대기 타이머 취소, 연결 시도 중 중복 금지), RECONNECTING→SYNCING→CONNECTED. 연결 장애/요청 실패 때 기존 경보 보존. 연결 세대가 바뀐 이전 요청 결과 무시. REST 성공만으로 실시간 연결 정상 판정하지 않음.
- D-26: FPS, 지연 ms, CPU%, 메모리%, 온도 카드 및 지표 선택형 SVG 시계열(Devices/Analytics). lastSeen 기준 중복 방지, 장치별 최대 60개, 브라우저 세션 메모리 보관. 보고 시각이 미래/유효하지 않거나 오프라인일 때 신규 점 생성 안 함. 값 미수신/통신 장애/Heartbeat 간격 경고 시 선 분리. CPU/메모리는 0~100 progress. FPS 0과 미측정 N/A 구분.
- D-27: 공통 복구 액션 및 데이터 최신성, 장치/이벤트/성능 Empty와 미확인 구분. 기존 상세 모달 재시도 유지.

## Mock 검증
`.env.local`에 `VITE_USE_MOCK=true`와 `VITE_MOCK_SCENARIO=performance` 설정 후 Vite 재시작. 5초 간격 가상 HEALTH를 수신하는 명시적 시뮬레이션 모드에서 Devices/Analytics 차트 확인. `device-error`는 카메라 오류/FPS 0/온도 N/A, `device-fault`는 장치 오류, `no-health`는 미수신, `offline`은 오프라인과 기존 화염 경보 유지, `empty`는 빈 데이터, `fire`는 활성 경보. 일반 Mock 시나리오의 마지막 보고 시각은 기존처럼 고정이며 재조회로 가짜 Heartbeat를 만들지 않음.

실제 재연결 검증은 실제 Backend 환경에서 `VITE_USE_MOCK=false`로 변경 후 서버 중단/복구를 통해 진행. 연결 재시도 중 수동 버튼 클릭, 복구 이후 REST 동기화 확인. Mock 전송에서 별도 강제 연결 끊기 버튼은 추가하지 않음.

## 검증 결과 및 남은 범위
- v3.2 원본 전체 테스트: 65개 중 57 통과, 8 실패.
- v3.3 전체 테스트: 75개 중 67 통과, 8 실패. 동일 기존 실패(REST detection_id 필수 여부, alert type, 날짜/UTC, Alert schema 명칭 및 상태, Mock monitoring/status 경로 기대값). 신규 D-24~27 테스트 7/7 통과; 신규 Mock scenario 3/3 통과.
- TypeScript transpileModule 구문 검사 44개 JS/JSX 오류 0. React SSR smoke check(DeviceCard/PerformanceChart/DataState) 통과.
- Vite build는 제공된 node_modules가 Windows native binding만 포함하여 Linux 실행 환경에서 Rolldown Linux binding 미설치 오류 발생. 실제 브라우저 및 Backend 연동은 미검증.
- ai_status 및 inference_latency_ms는 현재 REST Schema에 없어 실데이터 연동 미완료(N/A). AI 오류 배지는 표현 및 순수 로직 검증만 수행. 역할 C와 필드/enum/단위 합의 필요. 상세 FE-11 통계/비교 분석(P1)은 이번 범위 제외.
- Heartbeat 경고 30초는 기존 설정 기본값 유지. 시계열 60개 제한, SVG 선택, 장애별 색상 및 별도 performance Mock 시나리오는 이번 구현에서 정한 방식.
