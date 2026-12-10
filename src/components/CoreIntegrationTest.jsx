import { Navigate } from "react-router-dom";
import { useMonitoring } from "../core/MonitoringContext.jsx";

export default function CoreIntegrationTest() {
  // Defense in depth: do not expose raw diagnostic state in a production build.
  return import.meta.env.DEV
    ? <CoreIntegrationTestContent />
    : <Navigate to="/overview" replace />;
}

function CoreIntegrationTestContent() {
  const {
    state,
    activeAlertCount,
    refreshData,
    isMock,
  } = useMonitoring();

  return (
    <section style={{ padding: "24px" }}>
      <h2>FIRESIGHT Core Integration Test</h2>

      <p>
        Mode: {isMock ? "MOCK" : "LIVE"}
      </p>

      <p>
        Connection: {state.connectionState.status}
      </p>

      <p>
        Stale: {String(state.connectionState.isStale)}
      </p>

      <p>
        Loading: {String(state.isLoading)}
      </p>

      <p>
        Snapshot: {String(state.hasSnapshot)}
      </p>

      <p>Devices: {state.devices.length}</p>

      <p>Alerts: {state.alerts.length}</p>

      <p>Active Alerts: {activeAlertCount}</p>

      <p>
        Error: {state.error ? String(state.error) : "None"}
      </p>

      <button
        onClick={refreshData}
        disabled={state.isLoading}
      >
        Refresh Data
      </button>

      <h3>Devices</h3>
      <pre>
        {JSON.stringify(state.devices, null, 2)}
      </pre>

      <h3>Alerts</h3>
      <pre>
        {JSON.stringify(state.alerts, null, 2)}
      </pre>

      <h3>Performance</h3>
      <pre>
        {JSON.stringify(state.performance, null, 2)}
      </pre>
    </section>
  );
}
