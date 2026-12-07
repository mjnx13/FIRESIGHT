import { useMonitoring } from "../core/MonitoringContext";

export default function EventsPage() {
  const { state } = useMonitoring();

  const alerts = state.alerts;

  return (
    <section>
      <h1>Events</h1>
      <p className="page-description">
        화염 및 연기 경보 이력 조회
      </p>

      <div className="panel">
        <h2>이벤트 이력</h2>

        {!state.hasSnapshot ? (
          <div className="empty-state">
            이벤트 데이터를 확인하지 못했습니다.
          </div>
        ) : alerts.length === 0 ? (
          <div className="empty-state">
            조회된 이벤트가 없습니다.
          </div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Alert ID</th>
                  <th>발생 시각</th>
                  <th>유형</th>
                  <th>장치</th>
                  <th>상태</th>
                </tr>
              </thead>

              <tbody>
                {alerts.map((alert) => {
                  const status =
                    alert.alertState ?? alert.status;

                  return (
                    <tr key={alert.alertId}>
                      <td>{alert.alertId}</td>
                      <td>{alert.triggeredAt ?? "N/A"}</td>
                      <td>
                        {alert.type ?? alert.alertType ?? "N/A"}
                      </td>
                      <td>{alert.deviceId}</td>
                      <td>
                        <span
                          className={
                            status === "WARN"
                              ? "red"
                              : ""
                          }
                        >
                          {status ?? "UNKNOWN"}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}