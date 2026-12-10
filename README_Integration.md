# FIRESIGHT v4.1 — D-28 / D-29 / D-31

## 적용 범위
- 원본: frontend_v4.1.zip. D-33/D-45/D-43/D-44 유지. 기존 Integration 미적용 상태.
- `.env`: v4.1의 10.10.108.178:8000 및 /api/v1, /ws/alerts 유지, Heartbeat 기본값 30초 명시.
- `.env.example`: WS 경로를 현재 설정과 통일 (서버 계약 확정 아님).
- `ApiClient.js`: 상세 ID 일치 검증, 네트워크 오류 안내.
- `WebSocketClient.js`: URL, 서버 이벤트 유형과 payload ID 검증; 내부 연결 이벤트 위조 방지.
- `scripts/check-backend.mjs`: 읽기 전용 서버 진단. OpenAPI 일부 경로, GET CORS, 목록/첫 상세, 미존재 ID 404, 집계 비교, WS handshake. 실제 ALERT/CLEARED 발생은 하지 않음.
- `test/backend-integration.test.mjs`: 로컬 HTTP/WS 및 진단 회귀 7건.
- `README.md`: 기존 D-50 문서에서 Integration 관련 설명 및 테스트 수 최신화.

## 적용
ZIP의 `.env`, `.env.example`, `README.md`, `src`, `test`, `scripts`를 프로젝트 루트에 복사. 로컬 추가 수정이 있다면 diff를 검토한다. 로그 및 이 파일은 참고 자료이며 프로젝트에 복사할 필요 없음. `.env.local`은 패치에 포함하지 않았다. 서버 미가동 시 기존 `VITE_USE_MOCK=true` 유지.

```powershell
cd D:\Code\frontend
node --test test/backend-integration.test.mjs
npm.cmd run test:all
```

Node 22.16.0에서 수정 전 131/131, 신규 7/7, 수정 후 138/138 통과. 로컬 테스트용 HTTP/WS 서버를 사용했으며 실제 역할 C 서버와 브라우저 E2E는 미검증. Linux에서 첨부 Windows 의존성의 native binding 누락으로 lint/build는 완료하지 못함.

## 실서버 가동 후
역할 C의 IP/포트/WS 경로를 확인한다. `.env.local`에서 `VITE_USE_MOCK=false`로 변경 (기존 나머지 설정 유지), 실행 중인 Vite 종료 후 재시작.

```powershell
Test-NetConnection 10.10.108.178 -Port 8000
node --env-file=.env --env-file=.env.local scripts/check-backend.mjs http://localhost:5173
$LASTEXITCODE
npm.cmd run lint
npm.cmd run build
npm.cmd run dev
```

진단 종료 코드: 0 모든 실행 검사 통과, 1 필수 실패, 2 확인 대기. Node 환경변수 로딩은 Vite 모드별 설정과 완전히 동일하지 않다. 브라우저 F12에서 REST 200, WS 101, CORS 오류 여부 확인. 역할 C와 테스트 ALERT/CLEARED 발행 후 Overview/Monitoring/Events 및 상세 확인. ACK와 통계 API 실서버 검증은 별도. 진단은 서버 변경 요청을 보내지 않는다.

목록 기반 집계 유지: `GET /devices` + `GET /alerts`로 공통 Snapshot을 갱신. `/monitoring/status`는 비교용이며 페이지네이션 및 조회 시점 차이를 확인해야 한다. DB 저장 완료 후 WS 발행, 이벤트 포맷/Origin 및 최신 OpenAPI는 역할 C 협의 필요. `.env.local`은 커밋하지 않는다. `.env`의 사설 주소는 저장소 공유 정책을 검토 후 커밋한다.
