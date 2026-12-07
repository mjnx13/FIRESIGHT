import { useMonitoring } from "../core/MonitoringContext";

export default function OverviewPage() {
  const { state, activeAlertCount } = useMonitoring();

  const { devices, alerts, hasSnapshot } = state;

  const onlineCount = devices.filter(
    (device) => device.status === "ONLINE"
  ).length;

  const metrics = [
    {
      label: "등록 장치",
      value: `${devices.length}대`,
    },
    {
      label: "연결 장치",
      value: `${onlineCount}대`,
    },
    {
      label: "활성 경보",
      value: `${activeAlertCount}건`,
    },
    {
      label: "조회 경보",
      value: `${alerts.length}건`,
    },
  ];

  return (
    <section>
      <h1>Overview</h1>
      <p className="page-description">
        전체 시스템 및 최근 위험 이벤트 요약
      </p>

      {activeAlertCount > 0 && (
        <div className="alert-banner">
          ⚠ 활성 위험 경보 {activeAlertCount}건
        </div>
      )}

      <div className="kpi-grid">
        {metrics.map((metric) => (
          <div className="kpi-card" key={metric.label}>
            <span>{metric.label}</span>
            <strong>
              {hasSnapshot ? metric.value : "—"}
            </strong>
          </div>
        ))}
      </div>

      <div className="panel">
        <h2>시스템 정보</h2>
        <p>
          마지막 갱신: {state.lastUpdatedAt ?? "N/A"}
        </p>
      </div>
    </section>
  );
}