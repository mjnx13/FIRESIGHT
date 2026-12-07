import { useMonitoring } from "../core/MonitoringContext";

export default function MonitoringPage() {
  const { state, activeAlerts } = useMonitoring();

  const detections = Object.values(state.detections);

  return (
    <section>
      <h1>Monitoring</h1>
      <p className="page-description">
        실시간 탐지 결과 및 활성 경보
      </p>

      <div className="panel">
        <h2>활성 경보</h2>

        {!state.hasSnapshot ? (
          <p>경보 상태 미확인</p>
        ) : activeAlerts.length === 0 ? (
          <p>조회된 활성 경보가 없습니다.</p>
        ) : (
          activeAlerts.map((alert) => (
            <div
              className="alert-banner"
              key={alert.alertId}
            >
              <strong>
                ⚠ {alert.type ?? alert.alertType ?? "경보"}
              </strong>

              <p>Alert ID: {alert.alertId}</p>
              <p>Device: {alert.deviceId}</p>
            </div>
          ))
        )}
      </div>

      <div className="panel">
        <h2>최근 AI 탐지 결과</h2>

        {detections.length === 0 ? (
          <div className="empty-state">
            수신된 DETECTION 데이터가 없습니다.
          </div>
        ) : (
          <pre>
            {JSON.stringify(detections, null, 2)}
          </pre>
        )}
      </div>
    </section>
  );
}