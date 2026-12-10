# FIRESIGHT | 관리자 관제 Frontend

JetRover 기반 온디바이스 AI 화염·연기 탐지 및 실시간 경보 관제 웹 애플리케이션

> **개발 상태 (2026-12-10):** Frontend v4.1 + D-28/D-29/D-31 Integration 패치 기준. 기존 D-33 · D-45 · D-43 · D-44 유지. 로컬 자동화 테스트 138/138 통과 (기존 131건 + 통합 7건). 실제 Backend 연동, 브라우저 E2E, 최종 배포 검증은 별도 진행 필요.

## 목차

1. [Project Overview](#1-project-overview)
2. [System Architecture](#2-system-architecture)
3. [Technology Stack](#3-technology-stack)
4. [Directory Structure](#4-directory-structure)
5. [Installation & Execution](#5-installation--execution)
6. [Environment Variables](#6-environment-variables)
7. [REST API & WebSocket](#7-rest-api--websocket)
8. [Functional Requirements](#8-functional-requirements)
9. [Mock Scenarios](#9-mock-scenarios)
10. [Automated Testing](#10-automated-testing)
11. [Error Handling](#11-error-handling)
12. [Known Limitations](#12-known-limitations)

## 1. Project Overview

FIRESIGHT는 JetRover의 카메라 및 AI 모델에서 발생한 화염·연기 탐지 결과와 경보, 장치 상태를 시설·안전 관리자가 웹에서 확인할 수 있도록 지원하는 시스템이다. Frontend(역할 D)는 메타데이터 중심의 관제 UI, REST API 및 WebSocket 연동, 공통 상태 관리와 장애 복구를 담당한다.

- 종합 관제: 등록 장치, 연결 상태, 활성 경보 및 최근 경보 이력 확인
- 실시간 관제: 화염·연기 탐지 결과, 신뢰도, Bounding Box 및 시간적 검증 결과 표시
- 이벤트 관리: 경보 발생·해제 이력, 상세 조회, 날짜·유형·상태별 필터링
- 장치 관리: 연결 상태, 카메라 오류, 마지막 통신 시각 및 기본 성능 정보 확인
- 성능 분석: 장치 성능 시계열 및 AI 평가 지표 비교

Frontend는 화재 위험을 직접 판정하거나 현장 경보를 제어하지 않는다. Edge/Backend의 판정 결과를 표시하며, 통신 장애 시 최신 상태를 확인할 수 없음을 명시한다. 실제 데이터와 테스트 데이터는 구분한다.

## 2. System Architecture

### 2.1 전체 시스템 연동 구조 (설계 기준)

```mermaid
flowchart LR
    CAM[Camera] --> AI[AI Detection]
    AI --> EDGE[JetRover / Temporal Verification]
    EDGE --> LOCAL[Local Alert]
    EDGE --> BE[Backend]
    BE --> DB[(Database)]
    DB --> BE
    BE -->|REST API / WebSocket| FE[React Frontend]
```

전체 AI·Edge·Backend 연동 흐름을 나타낸 설계도이며 실제 장치 통합 시험이 완료되었다는 의미는 아니다. 현장 경보는 관리자 웹 연결에 의존하지 않도록 설계한다.

### 2.2 Frontend Architecture

```mermaid
flowchart TD
    REST[REST API / Mock API] --> API[ApiClient]
    API --> DATA[monitoringData]
    SCHEMA[rest.schema.json / monitoring.js] --> DATA
    DATA --> SERVICE[MonitoringService]
    WS[WebSocket / MockWebSocketClient] --> SERVICE
    TEMP[temporal.js] --> SERVICE
    SERVICE -->|dispatch| STORE[monitoringReducer]
    STORE --> CTX[MonitoringContext / useMonitoring]
    CTX --> O[Overview]
    CTX --> M[Monitoring]
    CTX --> E[Events]
    CTX --> D[Devices]
    CTX --> A[Analytics]
    DATA --> DETAIL[EventDetailModal]
```

| 계층 | 담당 파일 | 역할 |
|---|---|---|
| Communication | `ApiClient.js`, `WebSocketClient.js` | HTTP 요청, 오류 처리, WebSocket 구독·재연결 |
| Data Model | `monitoring.js`, `rest.schema.json`, `temporal.js` | 응답 검증, snake_case → camelCase 변환, 탐지 데이터 정규화 |
| Service | `monitoringData.js`, `MonitoringService.js` | 검증된 목록 조회, 이벤트 처리, REST 재동기화 |
| State | `MonitoringContext.jsx`, `monitoringReducer.js` | React Context + useReducer 기반 공통 상태 저장·배포 |
| Presentation | `pages/`, `components/` | 관제 화면, 이력 및 성능 데이터 표시 |

`main.jsx`에서 `MonitoringProvider`로 앱을 감싼다. Provider가 통신 모드에 맞는 WebSocket Client와 MonitoringService를 생성하고 `initialize()` / `dispose()`를 관리한다. 미사용 `useMonitoringBootstrap.js`는 D-45에서 삭제했다.

### 2.3 공통 상태 및 동기화 정책

- `devices`, `alerts`: 검증된 REST 목록 Snapshot을 기준으로 갱신한다.
- `detections`, `detectionWatermarks`: 장치별 최신 DETECTION을 관리한다. 지연·동일 시각 프레임을 무시하고 REST Snapshot으로 덮어쓰지 않는다.
- `performance`, `performanceHistory`: 장치 보고값 및 장치별 최대 60개의 시계열 표본을 메모리에 저장한다. 누락값과 통신 공백은 보간하지 않는다.
- `connectionState`, `hasSnapshot`, `isLoading`, `error`, `lastUpdatedAt`, `lastSnapshotAt`: 연결·조회 상태 및 데이터 최신성 표시 기준이다.
- `activeAlerts`: `WARN` 경보 Selector. 관리자 확인 여부는 경보 해제와 별개다.

`ALERT`, `CLEARED`, `HEALTH`, `ACKNOWLEDGED`는 REST 재조회 신호로 처리한다. 진행 중인 요청은 직렬화하고 추가 요청을 병합한다. 명시적 Event ID가 있으면 최근 최대 1,024건 범위에서 중복을 제거한다. 연결 세대(epoch)가 바뀌면 이전 연결의 REST 응답은 반영하지 않는다. 재연결 시 표시용 탐지 프레임을 초기화하지만 마지막 탐지 시각은 유지한다.

## 3. Technology Stack

| 구분 | 기술 | 기준 버전 (package-lock.json) |
|---|---|---|
| Runtime | Node.js | 22.12 이상 권장 (테스트: 22.16.0) |
| UI | React / React DOM | 19.3.1 |
| Build | Vite / @vitejs/plugin-react | 8.4.0 / 6.3.0 |
| Routing | React Router DOM | 7.18.7 |
| Language / Styling | JavaScript (ES Modules), JSX, CSS | — |
| Communication | Fetch API, WebSocket, AbortController | 브라우저 내장 API |
| Validation | Ajv / ajv-formats | 8.20.0 / 3.0.1 |
| Code quality | Oxlint | 1.96.0 |
| Tests | Node.js built-in test runner (`node:test`) | — |
| Charts | React + CSS / SVG | 별도 차트 라이브러리 없음 |

Vite의 Node.js 엔진 요구사항은 `^20.19.0 || >=22.12.0`이다. 이 프로젝트의 테스트 및 Integration 진단 스크립트에는 Node.js 22.12 이상 사용을 권장한다.

## 4. Directory Structure

```text
frontend/
├── public/
├── src/
│   ├── assets/
│   ├── components/
│   │   ├── common/                # 카드, 경보, 탐지, 상세 모달, 필터, 그래프
│   │   │   ├── EventFilter.jsx
│   │   │   ├── EventTable.jsx
│   │   │   ├── eventHistory.js
│   │   │   ├── TemporalChart.jsx
│   │   │   ├── PerformanceChart.jsx
│   │   │   └── AiEvaluationPanel.jsx
│   │   ├── layout/                # Sidebar, Header, ConnectionStatus, AppLayout
│   │   └── CoreIntegrationTest.jsx # 개발 환경 전용 진단 페이지
│   ├── core/
│   │   ├── ApiClient.js
│   │   ├── WebSocketClient.js
│   │   ├── MockWebSocketClient.js
│   │   ├── MonitoringContext.jsx
│   │   ├── MonitoringService.js
│   │   ├── monitoringData.js
│   │   ├── monitoringReducer.js
│   │   └── performanceHistory.js
│   ├── hooks/useMonitoringClock.js
│   ├── mocks/                     # 9종 시나리오, 가상 API/탐지/AI 평가
│   ├── models/                    # REST Schema, 모델, UI 상태 및 평가 검증
│   ├── pages/                     # Overview, Monitoring, Events, Devices, Analytics
│   ├── styles/                    # 공통 스타일 및 AI 분석 전용 CSS
│   ├── App.jsx                    # 라우팅
│   └── main.jsx                   # 앱 진입점 및 MonitoringProvider
├── test/                          # 단위·회귀 테스트 및 fixtures/
├── scripts/                       # 읽기 전용 실제 Backend 진단 스크립트
├── .env                           # 기본 환경변수
├── .env.example                   # 환경변수 예시
├── .env.local                     # 로컬 우선 설정 (Git 제외)
├── .oxlintrc.json
├── package.json
├── package-lock.json
├── vite.config.js
└── README.md
```

## 5. Installation & Execution

프로젝트 루트(`package.json`이 있는 위치)에서 실행한다. 아래는 Windows PowerShell 기준이며 macOS/Linux에서는 `npm.cmd` 대신 `npm`을 사용한다.

### 5.1 설치 및 개발 서버 실행

```powershell
node -v
npm.cmd -v
npm.cmd ci
npm.cmd run dev
```

서버 미실행 상태에서는 6장의 Mock 설정을 먼저 적용한다. Vite 기본 개발 주소: `http://localhost:5173` (실제 포트는 터미널의 Local 주소 확인).

| Route | 페이지 |
|---|---|
| `/` | `/overview`로 이동 |
| `/overview` | 종합 관제 |
| `/monitoring` | 실시간 경보 및 탐지 |
| `/events` | 이벤트 이력 및 검색 |
| `/devices` | 장치 상태 |
| `/analytics` | 장치 성능 및 AI 평가 |
| `/core-test` | 개발 환경 전용 진단 화면 |

### 5.2 배포 빌드 및 로컬 Preview

```powershell
npm.cmd run lint
npm.cmd run build
npm.cmd run preview
```

`dist/`에 빌드 결과물이 생성된다. Preview 기본 주소는 `http://localhost:4173`이며, 이는 배포 빌드 확인용 서버로 일반 개발 포트(5173)와 다르다. 일반 Production 빌드에서는 `/core-test`가 등록되지 않고 `/overview`로 이동하도록 구성되어 있다. 실제 Bundle 제외 여부는 빌드 후 검증한다. 운영 배포 서버는 BrowserRouter 직접 경로 접근을 위해 SPA fallback을 설정해야 한다.

설치 중 Windows `EPERM`이 발생하면 실행 중인 Vite/Node 프로세스가 모듈을 사용 중인지 확인하고 종료한 뒤 `npm.cmd ci`를 다시 실행한다. 다른 OS에서 복사한 `node_modules`는 사용하지 않고 해당 OS에서 재설치한다.

## 6. Environment Variables

| 변수 | 예시 | 설명 |
|---|---|---|
| `VITE_API_BASE_URL` | `http://localhost:8000/api/v1` | REST API 기본 주소. 미설정 시 `/api/v1` |
| `VITE_WS_URL` | `ws://localhost:8000/ws/alerts` | WebSocket 주소. 서버 규격 확인 필요 |
| `VITE_USE_MOCK` | `true` | 문자열 `true`일 때 Mock 사용, 그 외 실제 통신 |
| `VITE_MOCK_SCENARIO` | `fire` | Mock 시나리오 이름. 미설정 시 `normal` |
| `VITE_HEARTBEAT_WARN_SECONDS` | `30` | 마지막 통신 지연 표시 기준(초), 기본 30 |

### 6.1 Mock 모드 (Backend 없이 개발)

프로젝트 루트의 `.env.local`:

```dotenv
VITE_USE_MOCK=true
VITE_MOCK_SCENARIO=fire
VITE_HEARTBEAT_WARN_SECONDS=30
```

### 6.2 실제 Backend 모드

다음 주소는 localhost 예시이다. 역할 C가 제공한 실제 호스트와 포트로 교체한다.

`.env`:

```dotenv
VITE_API_BASE_URL=http://localhost:8000/api/v1
VITE_WS_URL=ws://localhost:8000/ws/alerts
VITE_USE_MOCK=false
```

`.env.local`:

```dotenv
VITE_USE_MOCK=false
VITE_HEARTBEAT_WARN_SECONDS=30
```

- v4.1의 `.env`와 `.env.example`을 `/ws/alerts`로 통일했다. 과거 설계서의 `/ws/v1/alerts`와는 다르며 실제 Endpoint는 역할 C 확인 전 미확정이다.
- `.env.local`이 `.env`의 동일 키를 덮어쓴다. 모드별 `.env.development*` / `.env.production*`와 실행 환경 변수도 우선순위에 영향을 준다. 환경변수 수정 후 Vite를 재시작하고 배포용 값 변경 시 재빌드한다.
- `VITE_*` 변수는 브라우저 번들에 노출된다. 비밀번호, API 비밀키 등은 넣지 않는다. 로컬 사설 IP는 개인 설정에 관리하고 저장소 공개 전 설정 파일을 검토한다.
- Heartbeat 지연 기준은 UI 표시 정책이며 실제 장치 오프라인 판정 기준이 아니다.

## 7. REST API & WebSocket

### 7.1 REST API (현재 ApiClient 구현 목록)

Base URL: `/api/v1`. 아래 경로는 Frontend 구현 기준이며 실제 Backend 지원 여부는 최신 OpenAPI 및 응답으로 확인해야 한다.

| Method | Endpoint | Client method | 화면 연결 |
|---|---|---|---|
| GET | `/api/v1/devices` | `getDevices()` | 공통 장치 Snapshot |
| GET | `/api/v1/devices/{id}` | `getDeviceDetail(id)` | 상세 조회 메서드 구현, Devices 화면은 목록 기반 |
| GET | `/api/v1/alerts` | `getAlerts(filters)` | 공통 경보 Snapshot |
| GET | `/api/v1/alerts/{id}` | `getAlertDetail(id)` | Events 상세 모달 |
| GET | `/api/v1/monitoring/status` | `getMonitoringStatus()` | 호출 및 모델 구현, 화면 집계에는 미사용 |
| GET | `/api/v1/statistics` | `getStatistics()` | 호출 및 모델 구현, 화면 미연결 |
| PATCH | `/api/v1/alerts/{id}/ack` | `acknowledgeAlert(id)` | 호출 및 모델 구현, 관리자 확인 버튼 미연결 |

목록 API는 배열(`[]` 포함), 상세 API는 객체를 기대한다. `ApiClient`는 원본 JSON을 반환하고 `monitoringData` 및 데이터 모델 계층이 응답을 검증·변환한다. Integration 패치는 상세 응답 ID 검증과 WebSocket 수신 검증을 추가한다.

현재 종합 관제는 `GET /devices` + `GET /alerts`를 병렬 조회한 검증된 공통 Snapshot을 기준으로 화면에서 집계한다. `/monitoring/status`는 별도의 화면 데이터 소스로 사용하지 않는다. 전체 건수의 정확성은 Backend 목록의 범위 및 페이지네이션 정책에 의존한다.

`src/models/rest.schema.json`은 파일 설명상 Backend OpenAPI 3.1.0 v0.1.0에서 파생된 스키마로, 날짜·경보 상태·탐지 ID 검증을 Frontend에서 보강했다. 최신 OpenAPI 원본과의 최종 대조는 미완료다. `WARN` / `CLEARED`의 상태·해제 시각 관계, UTC 시각, `detection_id`, REST 상세 탐지의 정규화 XYXY 좌표(0~1) 및 좌표 순서를 검증한다. 연결된 상세 `detection` 객체는 null일 수 있다. 숫자 0, 미측정 null 및 원본 소수 초 문자열은 구분·보존한다.

### 7.2 WebSocket

현재 설정 후보: `ws://<BACKEND_HOST>:8000/ws/alerts`.

| 메시지 type | 처리 방식 |
|---|---|
| `ALERT` | 경보 ID 검증 후 REST 재조회 |
| `CLEARED` | 경보 ID 검증 후 REST 재조회, 기존 이력 유지 |
| `ACKNOWLEDGED` | 경보 ID 검증 후 REST 재조회, 관리자 확인 상태 갱신 |
| `HEALTH` | 장치 ID 검증 후 REST 재조회, 장치 및 성능 상태 갱신 |
| `DETECTION` | 탐지 데이터 검증·정규화 및 최신 프레임 반영 |

Service는 `event.data` 또는 `event.payload` 객체를 읽는다. 다음은 구현을 설명하기 위한 **가상 메시지**이며 실제 계약이 아니다.

```json
{"type":"ALERT","event_id":"evt-001","data":{"alert_id":"alert-fire-01"}}
```

```json
{"type":"DETECTION","data":{"device_id":"jetrover-01","detected_at":"2026-12-10T04:00:00Z","detections":[{"detection_id":"det-001","class_name":"fire","confidence":0.94,"bbox":[0.15,0.20,0.45,0.65]}],"temporal":{"frames":[1,0,1],"hit_count":2,"total_frames":3,"result":"WARN"}}}
```

DETECTION/temporal 구조는 잠정 규격이다. Mock BBox는 정규화 좌표로 검증하지만 실제 WebSocket BBox 단위는 미확정이며 화면에서 확정된 단위로 표시하지 않는다. 빈 탐지 배열은 최신 프레임인 경우 기존 탐지 결과를 비운다. `CONNECTION_ESTABLISHED`, `CONNECTION_LOST`, `CONNECTION_RETRYING`, `CONNECTION_RESTORED`는 Client 내부 연결 이벤트로 사용한다.

REST를 최신 경보 상태의 기준으로 사용하므로 **Backend DB 반영 완료 후 WebSocket 알림 발행**이 전제된다. 실제 이벤트 순번, 상태 버전, 스트림 ID, 시간 동기화 정책은 협의가 필요하다.

### 7.3 실제 서버 연동 및 CORS 확인

역할 C와 IP·Port, REST Prefix, WS Endpoint, 인증, 목록 범위, 메시지 형식, DB 저장 순서, 허용 Origin을 확인한다. 개발 기본 Origin은 `http://localhost:5173`, Preview는 `http://localhost:4173`이다. 다른 포트·호스트로 접속하면 해당 Origin을 별도로 확인한다. REST CORS와 WebSocket Origin 허용 정책은 구분한다.

```powershell
# 실제 서버 가동 후 역할 C의 주소로 변경해 실행
$backendHost = 'localhost'
Test-NetConnection $backendHost -Port 8000
Invoke-RestMethod "http://${backendHost}:8000/api/v1/devices"
Invoke-RestMethod "http://${backendHost}:8000/api/v1/alerts"
Invoke-WebRequest "http://${backendHost}:8000/openapi.json" -OutFile backend.openapi.json
```

서버 가동 및 `.env.local`의 `VITE_USE_MOCK=false` 전환 후 다음 읽기 전용 진단 스크립트를 사용한다.

```powershell
node --env-file=.env --env-file=.env.local scripts/check-backend.mjs http://localhost:5173
```

이 스크립트는 설정된 주소, 일부 OpenAPI 경로, 목록·상세, 응답 검증, GET CORS 헤더 및 WebSocket handshake 등을 검사한다. 상세는 목록의 첫 항목을 검사하며 detection_id 및 서버 집계의 차이는 확인 대기로 기록한다. Vite의 모든 환경변수 우선순위 또는 브라우저 CORS 판정을 완전히 재현하지 않는다. 종료 코드 0은 필수/선택 검사 통과, 1은 필수 실패, 2는 선택 검사 또는 상세 검증 대기이다.

브라우저 F12 → Network에서 목록/상세 REST 200 및 WS 101, CORS 오류 여부를 확인한다. 역할 C와 테스트 경보를 발생·해제하고 Overview 활성 경보 수, Monitoring 배너, Events의 동일 Alert ID 및 상세 상태를 비교한다. 서버가 실행되지 않았거나 실서버 경보 샘플이 없다면 해당 항목은 미검증으로 남긴다.

## 8. Functional Requirements

| ID | 기능 | 우선순위 | Frontend 구현 범위 및 잔여 검증 |
|---|---|---|---|
| FE-01 | 종합 관제 | P0 | 공통 목록 KPI, 최근 이벤트, 최신성 표시; 실서버 검증 필요 |
| FE-02 | 실시간 경보 | P0 | WARN/CLEARED 반영, 확인 상태 분리, 경보 보존; 실서버 검증 필요 |
| FE-03 | 탐지 결과 조회 | P0 | 탐지 클래스·신뢰도·BBox·temporal UI, 최신 프레임 관리; 실시간 규격 협의 필요 |
| FE-04 | 장치 상태 조회 | P0 | 연결·카메라·모델 버전·마지막 통신 표시; 실제 장치 검증 필요 |
| FE-05 | 이벤트 이력 조회 | P0 | Alert ID 기준 중복 제거·최신순 정렬 및 해제 정보 표시 |
| FE-06 | 이벤트 상세 조회 | P0 | 상세 모달, 탐지 정보, 재시도 및 갱신; REST temporal 미제공 |
| FE-07 | 이벤트 필터링 | P1 | D-43: KST 발생 날짜·FIRE/SMOKE·WARN/CLEARED 복합 필터, 결과 건수 및 초기화 |
| FE-08 | 카메라 및 장치 오류 | P0 | 오류·오프라인·미수신·Heartbeat 지연 구분; AI 실행 상태 실제 필드 미확정 |
| FE-09 | 통신 장애 대응 | P0 | 자동·수동 재연결, REST 재동기화, 기존 경보 보존; 실서버 복구 시험 필요 |
| FE-10 | 성능 지표 표시 | P0 | FPS·CPU·메모리·온도 및 시계열; 추론 지연 필드 미제공 |
| FE-11 | 성능 분석 | P1 | D-44: FPR/FNR/경보 지연 전후 비교, Precision·Recall·mAP; 실제 평가 결과 미연동 |
| FE-12 | 시스템 통합 검증 | P0 | 로컬 자동화 검증; AI–Edge–Backend–Frontend 실제 E2E 미완료 |

FE-07은 수신한 목록 내 Client-side Filtering이며 데이터 원본을 변경하지 않는다. 날짜는 KST 기준 발생 시각을 검색하고 해제 시각은 검색 기준이 아니다. FE-11은 Mock 모드에서만 가상 수치를 사용하며 실제 모드에서는 검증된 실험 보고서가 제공되기 전까지 N/A를 표시한다.

## 9. Mock Scenarios

`src/mocks/scenarios.js`의 `SCENARIO_NAMES` 기준 총 9종이다.

| `VITE_MOCK_SCENARIO` | 주요 확인 내용 |
|---|---|
| `normal` | ONLINE 장치 1대, 확인·해제된 화염 이력 1건, 활성 0건 |
| `performance` | ONLINE 장치 1대, 경보 없음, 약 5초 주기 가상 HEALTH 및 성능 갱신 |
| `device-fault` | 장치 상태 ERROR, 카메라 오류와 장치 오류 구분 |
| `no-health` | 상태 UNKNOWN, 마지막 통신·카메라·성능값 null, 미수신 표시 |
| `fire` | 미확인 화염 WARN 1건, 초기 가상 DETECTION |
| `smoke` | 관리자 확인 완료 연기 WARN 1건, 확인 후에도 활성 상태 유지, 초기 가상 DETECTION |
| `device-error` | 장치 ONLINE, 카메라 ERROR, FPS 0, 온도 null |
| `offline` | 장치 OFFLINE, 기존 활성 화염 WARN 및 마지막 보고값 유지 |
| `empty` | 장치·경보 목록 모두 빈 배열, 정상 Empty State |

`.env.local`의 시나리오 값을 변경하고 개발 서버를 재시작한다. `performance` 외 시나리오는 고정된 과거 시각을 사용하는 Fixture이므로 ONLINE으로 보고된 장치도 Heartbeat 지연 표시가 나타날 수 있다. `offline`은 **장치** 오프라인을 재현하는 것으로 Backend WebSocket 연결 단절과 동일하지 않다.

Mock API는 서버에 접속하지 않고 HTTP와 유사한 Response를 반환한다. MockWebSocketClient는 fire/smoke 등 조건을 충족한 장치에 초기 탐지 프레임을 한 번 발행하며 실제 연속 탐지 스트림을 생성하지 않는다. `performance`에서만 주기적인 HEALTH를 발행한다. Mock 데이터는 인스턴스별로 독립적이며 새로고침 시 초기화된다.

FE-11의 가상 AI 평가 데이터는 `src/mocks/aiEvaluation.js`에 별도로 존재하며 시나리오 9종과 독립적이다. 실제 AI 성능 개선의 근거로 사용할 수 없다.

## 10. Automated Testing

### 10.1 실행 명령

```powershell
# REST 모델, ApiClient, Mock 데이터 중심 테스트
npm.cmd test

# 전체 단위 및 회귀 테스트
npm.cmd run test:all

# D-24~D-27 장애 복구·성능·UI 상태 테스트
npm.cmd run test:d24-d27
```

### 10.2 주요 테스트 파일

| 파일 | 검증 내용 |
|---|---|
| `monitoring.test.js` | REST Schema, 데이터 모델, API 오류 및 Mock |
| `core-ui.test.mjs` | 공통 Service/Reducer 및 상태 흐름 |
| `alert-detection-ui.test.mjs` | 경보·탐지·시간적 검증 UI 데이터 |
| `device-ui.test.mjs` | 장치 상태, 오류 및 Heartbeat |
| `event-history-ui.test.mjs` | 이력·상세·오류 처리 |
| `recovery-performance-ui.test.mjs` | 통신 복구, 성능 이력, 공통 상태 |
| `d33-ordering.test.mjs` | 탐지 순서 역전, 중복, 재연결 및 REST 경쟁 상황 |
| `d45-cleanup.test.mjs` | 디버깅 코드 제거 및 개발 라우팅 분리 |
| `d43-event-filter.test.mjs` | 날짜·유형·상태 필터 및 원본 불변성 |
| `d44-ai-evaluation.test.mjs` | AI 평가 데이터 검증, 출처 분리 및 비교 지표 |
| `backend-integration.test.mjs` | 로컬 HTTP/WS 테스트 서버 연동 및 공통 상태 검증 |

개별 테스트는 `node --test test/d43-event-filter.test.mjs`와 같이 실행한다. `npm test`는 전체 테스트가 아니므로 최종 검증에는 `test:all`을 사용한다.

### 10.3 기준 테스트 결과 (2026-12-10)

| 적용 상태 | 전체 | 성공 | 실패 |
|---|---:|---:|---:|
| v4.1 (수정 전) | 131 | 131 | 0 |
| v4.1 + Integration 패치 | 138 | 138 | 0 |

위 결과는 첨부 소스와 패치를 조합한 Node.js 22.16.0 환경에서 `npm run test:all`을 재실행한 결과이다. 사용자 로컬의 실제 적용 상태에 따라 테스트 개수는 다를 수 있다. 통과율 100%가 실서버 연동·브라우저 E2E·Lint·Production Build 통과를 뜻하지 않는다.

## 11. Error Handling

| 상태/오류 | 처리 및 확인 사항 |
|---|---|
| Loading | 최초 또는 재조회 중임을 표시, 기존 데이터와 구분 |
| Empty | 유효한 Snapshot의 빈 배열 또는 검색 결과 0건을 표시 |
| Error | 조회 실패 메시지 및 재시도 제공 |
| Stale | 마지막 수신 데이터와 최신성 미확인 표시, 경보 임의 해제 금지 |
| `TIMEOUT` | 기본 10초 요청 제한, API 서버·네트워크 상태 확인 |
| `NETWORK_ERROR` | 서버 실행, 주소·포트, 방화벽, 브라우저 CORS 확인 |
| `HTTP_ERROR` | HTTP 상태 코드와 응답 메시지 확인 (404/422/5xx 등) |
| `INVALID_JSON` | JSON이 아닌 응답 또는 비정상 본문 확인 |
| `INVALID_DATA` | 응답 스키마 및 필드 경로(`issues[].path`) 확인 |
| `DETAIL_ID_MISMATCH` | 요청 ID와 응답 ID 불일치 확인 |
| Heartbeat 지연 | 현재 연결 미확인 상태 표시, 서버 보고 없이 OFFLINE 확정 금지 |
| 잘못된 DETECTION | 유효하지 않거나 과거/중복 프레임 무시 |

WebSocket은 비정상 종료 후 기본 3초 간격으로 재연결을 시도한다. 수동 재연결과 REST 재조회는 별도 동작이며 재연결 성공 시 최신 목록을 재조회한다. 동기화 실패 시 기존 데이터는 보존하고 오류 및 최신성 미확인 상태를 표시한다. 상세 모달은 경보 상태 변경 및 복구 기준에 따라 재조회하며 같은 ID의 기존 데이터를 상황에 따라 유지한다.

장애 진단 순서: (1) 실행 모드 및 환경변수 확인 → (2) Backend 가동 및 포트 확인 → (3) REST 응답·스키마 확인 → (4) 브라우저 CORS/WS handshake 확인 → (5) 재연결 후 Snapshot 및 각 페이지의 상태 일치 확인.

## 12. Known Limitations

| 항목 | 현재 제한 / 필요한 후속 작업 |
|---|---|
| 실서버 연결 | 역할 C 서버 가동 후 D-28/D-29/D-31 및 D-35 실제 연동 시험 필요 |
| API 계약 | 최신 OpenAPI 원본, WS 경로·메시지, 인증, CORS, 목록 범위 미확정 |
| DETECTION / temporal | 실제 좌표 단위·전송 주기·검증 구조 확인 필요; 상세 REST temporal 미포함 |
| 이벤트 순서 | 현재 시간·명시적 Event ID 기반 처리. 장치 시계 역행, 서버 재시작, 동일 시각의 서로 다른 프레임은 stream_id/frame_seq 규격 필요 |
| 장치 성능 | 실제 AI 실행 상태 및 추론 지연 필드 미제공/미확정; 성능 이력은 메모리 기반 |
| FE-07 검색 | 현재 수신 목록 내에서만 검색; 서버 페이지네이션 적용 시 검색 및 집계 정책 재설계 필요 |
| FE-11 평가 | 실제 실험 결과 미제공, `measured: null`; 가상 비교 수치는 Mock 전용 |
| 관리자 경보 확인 | PATCH 메서드 및 확인 상태 표시는 구현, 관리자 확인 버튼·오탐 피드백 미연결 |
| 추가 범위 | 원본 영상 스트리밍, 원격 제어 및 다중 장치 확장 기능은 이번 구현 완료 범위가 아님 |
| 배포 및 보안 | 인증·권한 및 운영 보안 검증 미완료; 개발 라우팅 제한은 인증 기능을 대체하지 않음 |
| 최종 품질 검증 | 이전 패치의 Linux 환경에서 Windows 전용 네이티브 의존성으로 Lint/Build 실행 불가. 개발 PC에서 재설치 후 최종 검사 및 브라우저 E2E 필요 |
| 환경변수 예시 | `.env.example`의 WS 경로를 현재 `.env`와 통일했으나 역할 C의 실제 경로 확인 필요 |

D-50은 위 코드 상태에 대한 기술 문서 정비 작업이다. 실제 Backend 검증 결과나 AI 실험 결과가 확보되면 관련 절과 테스트 결과를 갱신한다.
