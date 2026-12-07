import { useMonitoring } from "../core/MonitoringContext";

export default function DevicesPage() {
  const { state } = useMonitoring();

  return (
    <section>
      <h1>Devices</h1>
      <p className="page-description">
        JetRover 및 AI 시스템 상태
      </p>

      {!state.hasSnapshot ? (
        <div className="empty-state">
          장치 상태 미확인
        </div>
      ) : state.devices.length === 0 ? (
        <div className="empty-state">
          조회된 장치가 없습니다.
        </div>
      ) : (
        state.devices.map((device) => (
          <div className="panel" key={device.deviceId}>
            <h2>{device.deviceId}</h2>

            <div className="data-row">
              <span>장치 연결</span>
              <strong>{device.status ?? "UNKNOWN"}</strong>
            </div>

            <div className="data-row">
              <span>카메라</span>
              <strong>
                {device.cameraStatus ?? "UNKNOWN"}
              </strong>
            </div>

            <div className="data-row">
              <span>AI 모델</span>
              <strong>
                {device.aiStatus ?? "UNKNOWN"}
              </strong>
            </div>

            <div className="data-row">
              <span>모델 버전</span>
              <strong>
                {device.modelVersion ?? "N/A"}
              </strong>
            </div>
          </div>
        ))
      )}
    </section>
  );
}