# React + Vite

## FireSight 관리자 데이터와 Mock 사용법

프로젝트 루트에서 `npm ci`로 의존성을 설치하고 `npm test`로 REST 모델, Mock, UI 상태를 검증한다.
개발 PC의 `.env.local`에 다음 두 줄을 넣고 Vite를 다시 시작하면 백엔드 없이 동작한다.

```dotenv
VITE_USE_MOCK=true
VITE_MOCK_SCENARIO=fire
```

| 시나리오 | 확인할 데이터 |
|---|---|
| `normal` | 온라인 장치 1대, 과거에 확인·해제된 화염 경보, 현재 활성 0건 |
| `fire` | 미확인 화염 경보 1건. 확인하면 상태는 WARN으로 유지 |
| `smoke` | 확인은 완료했지만 여전히 활성인 연기 경보 |
| `device-error` | 장치 ONLINE, 카메라 ERROR, FPS 0, 온도 미측정 |
| `offline` | 장치 OFFLINE, 마지막 보고값과 활성 화염 경보 유지 |
| `empty` | 장치 목록과 경보 목록이 모두 빈 배열 |

화면에서는 `src/core/monitoringData.js`의 `monitoringData`를 사용한다.
아래는 `src/App.jsx`에서 사용할 수 있는 호출 예시다.

```js
import { monitoringData } from './core/monitoringData.js'
import { getUiStates } from './models/uiState.js'

async function loadCurrentAlerts() {
  const alerts = await monitoringData.getAlerts()
  return alerts.map(alert => ({ alert, states: getUiStates({ alert }) }))
}
```

같은 객체에서 `getDevices()`, `getDeviceDetail(id)`, `getAlertDetail(id)`, `acknowledgeAlert(id)`, `getOverview()`를 호출할 수 있다. 종합 관제는 조회된 두 목록을 기준으로 집계한다. 로컬 Mock은 클라이언트 인스턴스별로 독립적이며 페이지를 새로 열면 초기 시나리오로 돌아간다.

`src/models/rest.schema.json`에는 C·D의 OpenAPI 1.0.0에서 추출한 응답 스키마가 있다.
잘못된 응답은 `INVALID_DATA`와 필드 경로(`issues[].path`)로 확인한다. 값이 유효하면 `snake_case`를 `camelCase`로 변환하며 UTC 문자열의 소수 초, 숫자 0, 미측정 null을 보존한다. 기존 `ApiClient`의 REST 조회 메서드에서는 원본 JSON을 받을 수 있다.

`SUSPECTED`는 로컬 표시 입력(`getUiStates({ device, suspected: true })`)으로 시험한다. 실제 DETECTION 메시지 규격은 협의 중이다. Mock의 정상 카메라 코드는 `OK`로 두었다. 실서버의 다른 상태 문자열은 원값을 보존하고, 미확인 상태를 정상으로 표시하지 않는다. 개발용 원본 응답과 기대값은 `test/fixtures/monitoring.json`에 있다.

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and Oxlint's TypeScript related rules in your project.
