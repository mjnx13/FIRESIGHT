
import { useMonitoring } from "./core/MonitoringContext.jsx";
import { ACTION_TYPES } from "./core/monitoringReducer.js";
import "./App.css";

function App() {
  // 공통 상태 가져오기
  const {
    state,
    dispatch,
    activeAlertCount,
  } = useMonitoring();

  // 화염 경보 발생 테스트
  const testAlert = () => {
    dispatch({
      type: ACTION_TYPES.UPSERT_ALERT,
      payload: {
        alertId: "alert-001",
        deviceId: "jetrover-01",
        eventType: "FIRE",
        alertState: "WARN",
      },
      meta: {
        eventId: "event-001",
        receivedAt: new Date().toISOString(),
      },
    });
  };

  // 경보 해제 테스트
  const testCleared = () => {
    dispatch({
      type: ACTION_TYPES.UPSERT_ALERT,
      payload: {
        alertId: "alert-001",
        deviceId: "jetrover-01",
        alertState: "CLEARED",
      },
      meta: {
        eventId: "event-002",
        receivedAt: new Date().toISOString(),
      },
    });
  };

  // 통신 장애 테스트
  const testDisconnect = () => {
    dispatch({
      type: ACTION_TYPES.SET_CONNECTION_STATUS,
      payload: {
        status: "DISCONNECTED",
        isStale: true,
      },
    });
  };

  // 연결 상태 테스트
  const testConnect = () => {
    dispatch({
      type: ACTION_TYPES.SET_CONNECTION_STATUS,
      payload: {
        status: "CONNECTED",
        isStale: false,
      },
    });
  };

  // 상태 초기화
  const testReset = () => {
    dispatch({
      type: ACTION_TYPES.RESET_STATE,
    });
  };

  return (
    <main style={{ padding: "24px" }}>
      <h1>FIRESIGHT MANAGER</h1>
      <p>MonitoringStore Test</p>

      <section>
        <h2>System Status</h2>

        <p>등록 장치: {state.devices.length}대</p>
        <p>활성 경보: {activeAlertCount}건</p>
        <p>전체 경보: {state.alerts.length}건</p>
        <p>연결 상태: {state.connectionState.status}</p>
        <p>
          데이터 상태:{" "}
          {state.connectionState.isStale
            ? "STALE"
            : "CURRENT"}
        </p>
        <p>
          마지막 갱신: {state.lastUpdatedAt ?? "미수신"}
        </p>
      </section>

      <section
        style={{
          display: "flex",
          gap: "10px",
          flexWrap: "wrap",
        }}
      >
        <button onClick={testConnect}>
          연결 성공
        </button>

        <button onClick={testAlert}>
          ALERT 발생
        </button>

        <button onClick={testCleared}>
          CLEARED 해제
        </button>

        <button onClick={testDisconnect}>
          연결 장애
        </button>

        <button onClick={testReset}>
          초기화
        </button>
      </section>

      <section>
        <h2>MonitoringStore State</h2>

        <pre style={{ textAlign: "left" }}>
          {JSON.stringify(
            {
              ...state,
              processedEventIds: [
                ...state.processedEventIds,
              ],
            },
            null,
            2
          )}
        </pre>
      </section>
    </main>
  );
}

export default App;
