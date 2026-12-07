import { useMonitoring } from "../core/MonitoringContext";

export default function AnalyticsPage() {
  const { state } = useMonitoring();

  const performance = Object.values(state.performance);

  return (
    <section>
      <h1>Analytics</h1>
      <p className="page-description">
        AI 모델 및 시간적 검증 성능 분석
      </p>

      <div className="notice">
        P1 기능 · 상세 성능 분석 화면 구현 예정
      </div>

      <div className="panel">
        <h2>성능 데이터</h2>

        {performance.length === 0 ? (
          <div className="empty-state">
            수신된 성능 측정 데이터가 없습니다.
          </div>
        ) : (
          <pre>
            {JSON.stringify(performance, null, 2)}
          </pre>
        )}
      </div>
    </section>
  );
}