# FIRESIGHT D-44 — AI 성능 비교 분석 (FE-11, P1)

기준: frontend_v4.0 + D-33 + D-45 + D-43. Integration 패치는 선택이며 독립 적용 가능.

## 적용 파일
- 교체: `src/pages/AnalyticsPage.jsx`
- 신규: `src/components/common/AiEvaluationPanel.jsx`, `src/models/aiEvaluation.js`, `src/mocks/aiEvaluation.js`, `src/styles/aiEvaluation.css`, `test/d44-ai-evaluation.test.mjs`
- CSS는 AI 컴포넌트가 직접 import한다. 기존 components.css, .env, API 및 WebSocket은 변경하지 않는다. 추가 npm 패키지 불필요.

```powershell
cd D:\Code\frontend
node --test test/d44-ai-evaluation.test.mjs
npm.cmd run test:all
npm.cmd run lint
npm.cmd run build
npm.cmd run dev
```
개발 서버가 출력한 주소의 `/analytics`에 접속 (기본 http://localhost:5173/analytics).

## 설계 및 데이터 계약 (Frontend 내부 모델, Backend 합의 전)
- FE-10의 장치 성능 카드 및 기존 PerformanceChart는 유지한다. FE-11은 별도 패널이며 장치 미수신 상태에서도 표시한다.
- `resolveAiEvaluation({isMock, mock, measured})`는 정확히 해당 모드의 데이터만 사용한다. 실서버 모드에서 Mock으로 fallback하지 않는다.
- Mock: FPR 20%→8%, FNR 8%→7%, 경보 지연 0.4초→2.4초. 사용자 제공 설계 예시이며 측정 결과가 아니다. Precision/Recall/mAP은 null.
- 실서버 모드: 현재 `measured: null`이므로 N/A. 별도 실험 데이터 수집/저장/API는 이번 구현 범위 밖이다.
- 비율은 0~1의 유한한 number, 경보 발생 지연은 0 이상의 유한한 초 단위 number. null/누락은 미측정, 0은 유효한 측정값. 잘못된 형식은 데이터 전체를 invalid로 처리하며 임의 보정하지 않는다.
- 각 전후 비교 막대는 동일 축 사용: 비율 0~100%, 지연 0~max(1초, before, after). 변화량은 %p 또는 초, 둘 중 하나 미측정이면 N/A. 지연과 비율은 공통 축에 섞지 않는다.
- MEASURED 자료는 데이터셋, 모델 버전, 평가 프로토콜이 필수이며 mAP를 제공할 경우 mAP 기준도 필수. 출처 라벨을 검사하지만 실제 측정의 진위나 실험 조건의 비교 가능성은 사람이 검증해야 한다.

## 역할 A와 실험 데이터 협의
- 동일 데이터셋/모델 및 비교 가능한 평가 조건으로 전후 결과 제공. 영상/프레임/이벤트 단위, FP/TN/FN/TP 정의, 표본 수 및 판정 기준, 경보 지연의 시작·종료 시점과 집계 방식(평균/중앙값 등), mAP IoU 기준 확인.
- 경보 지연은 단일 추론 지연과 다르다. 실시간 FPS/경보 수로 FPR/FNR을 추정하지 않는다.
- 실험 결과가 확보되면 다음 내부 모델 구조로 변환한 후 AnalyticsPage의 `measured: null`에 검증된 보고서를 전달한다. 아래는 구조 예시이며 실측 자료가 아니다.

```js
const measuredReport = {
  source: 'MEASURED',
  metadata: {
    dataset: '실제 평가 데이터셋 이름',
    modelVersion: '실제 모델 버전',
    protocol: '실제 평가 단위 및 경보 지연 집계 기준',
    mapDefinition: null, // mAP가 제공되면 실제 IoU 기준 입력
  },
  comparison: {
    before: { fpr: null, fnr: null, alarmDelaySeconds: null },
    after: { fpr: null, fnr: null, alarmDelaySeconds: null },
  },
  detector: { precision: null, recall: null, map: null },
};
```

## 검증 결과
- 수정 전 120/120, D-44 신규 11/11, 전체 131/131, Integration 포함 136/136 통과.
- TypeScript JSX 변환 및 React SSR로 AI 패널의 Mock/실서버 미측정/유효한 측정 테스트 fixture/잘못된 출처 표시 확인. AnalyticsPage JSX 변환 확인. 실제 브라우저 전체 페이지 E2E는 아님.
- Linux 환경에서 첨부 Windows용 node_modules로 Lint/Build 실행 실패 (권한과 native binding 누락 확인). 개발 PC에서 최종 실행해야 한다.
- Mock 모드: `/analytics`에서 FE-10 유지, SIMULATED 표시, 전후 막대 및 변화량, Precision/Recall/mAP N/A 확인.
- 실제 모드: `VITE_USE_MOCK=false` 설정 후 개발 서버 재실행. 장치 서버가 꺼져 있어도 FE-11은 실험 미연동 N/A만 표시해야 한다. 이후 기존 설정 복원.
