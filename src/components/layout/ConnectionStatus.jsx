import { useMonitoring } from "../../core/MonitoringContext";

const STATUS_CONFIG = {
  CONNECTED: {
    label: "SERVER CONNECTED",
    color: "green",
  },
  DISCONNECTED: {
    label: "SERVER DISCONNECTED",
    color: "red",
  },
  CONNECTING: {
    label: "CONNECTING",
    color: "yellow",
  },
  RECONNECTING: {
    label: "RECONNECTING",
    color: "yellow",
  },
  SYNCING: {
    label: "SYNCING",
    color: "blue",
  },
  UNKNOWN: {
    label: "UNKNOWN",
    color: "gray",
  },
};

export default function ConnectionStatus() {
  const { state } = useMonitoring();

  const isMock =
    import.meta.env.VITE_USE_MOCK === "true";

  const { status, isStale } = state.connectionState;

  const config =
    STATUS_CONFIG[status] ?? STATUS_CONFIG.UNKNOWN;

  const label =
    isMock && status === "CONNECTED"
      ? "MOCK DATA READY"
      : config.label;

  return (
    <div className="connection-group" role="status">
      <span className={`connection-status ${config.color}`}>
        <span className="status-dot" />
        {label}
      </span>

      {isStale && (
        <span className="stale-label">
          {state.hasSnapshot
            ? "마지막 수신 데이터"
            : "최신 데이터 미확인"}
        </span>
      )}
    </div>
  );
}