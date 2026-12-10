# FIRESIGHT D-33 — 이벤트 순서 역전 처리

기준: frontend_v4.0.zip. 이전 Day4 Integration 패치와 함께 적용 가능.

## 적용
프로젝트 루트 기준으로 src/core/MonitoringService.js, src/core/monitoringReducer.js, test/core-ui.test.mjs를 교체하고 test/d33-ordering.test.mjs를 추가한다. 기존 .env, .env.local, ApiClient.js, WebSocketClient.js는 건드리지 않는다.

```powershell
node --test test/d33-ordering.test.mjs
npm.cmd run test:all
```

## 정책
- 장치별 detectedAt의 실제 시각을 비교한다. 시간대가 다른 동일 시각, 동일 timestamp 재전송, 이전 시각은 무시한다. 소수점 초의 정밀도를 보존한다. 동일 시각의 서로 다른 프레임은 먼저 수신한 유효 프레임을 유지한다.
- 연결 종료 시 마지막 탐지 및 경보 상태를 보존하며 stale로 표시한다. 재연결 시 화면용 탐지 데이터만 비우고 마지막 처리 시각은 유지한다. 새 탐지 프레임을 받기 전에는 미수신 상태로 표시한다. 경보는 REST 최신 상태로만 갱신한다.
- REST snapshot은 탐지 데이터를 덮어쓰지 않는다. 기존 connectionEpoch 검사 및 직렬화/후속 조회를 유지한다.
- 명시적 event_id/eventId가 있는 상태 이벤트는 stream/type/entity/id 조합으로 중복 제거한다. 최근 1024개만 유지하며, 재연결 및 REST 실패 시 캐시를 비워 재시도를 허용한다. ID 없는 이벤트는 기존 요청 병합으로 처리하며 임의의 중복 판정은 하지 않는다.
- core-ui.test.mjs의 기존 테스트 입력에 정상 detectedAt 및 detections를 추가했다. 기존 검증 목적은 유지한다.

## 결과 (Node v22.16.0)
- 원본 v4.0: 93/93 통과.
- D-33 신규: 12/12 통과.
- v4.0 + D-33: 105/105 통과.
- v4.0 + 이전 Integration + D-33: 110/110 통과.

## 제한
실제 Backend 서버 및 브라우저 E2E, lint/build는 이번 작업에서 검증하지 않았다. 실제 서버의 event_id 유일성, timestamp 단조 증가, frame_seq/stream_id 및 서버 재시작 시 시계 변경 정책 협의가 필요하다. timestamp 역행 시 프론트엔드는 자동 초기화하지 않으며 신규 세션/시퀀스 계약이 필요하다. 동일 시각의 다른 프레임 구분은 frame_seq 계약 이후 보완한다. TRACE/debugger 정리는 D-45 범위로 남긴다.
