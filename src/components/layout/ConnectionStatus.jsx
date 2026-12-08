
import { useMonitoring } from "../../core/MonitoringContext";

// 실제 Backend 연결 상태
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

// Mock 모드 연결 상태
const MOCK_STATUS_LABELS = {
  CONNECTED: "MOCK DATA READY",
  DISCONNECTED: "MOCK DISCONNECTED",
  CONNECTING: "MOCK LOADING",
  RECONNECTING: "MOCK RETRYING",
  SYNCING: "MOCK SYNCING",
  UNKNOWN: "MOCK UNKNOWN",
};

export default function ConnectionStatus() {
  const { state } = useMonitoring();

  const isMock =
    import.meta.env.VITE_USE_MOCK === "true";

  const { status } = state.connectionState;

  // 데이터 최신성 판별
  const isStale =
    !state.hasSnapshot ||
    state.connectionState.isStale !== false ||
    status !== "CONNECTED" ||
    Boolean(state.isLoading) ||
    Boolean(state.error);

  // 연결 상태 설정 조회
  const config =
    STATUS_CONFIG[status] ?? STATUS_CONFIG.UNKNOWN;

  // Mock / Backend 표시 문구 선택
  const label = isMock
    ? MOCK_STATUS_LABELS[status] ?? "MOCK UNKNOWN"
    : config.label;

  return (
    <div className="connection-group" role="status">

      {/* 연결 상태 */}
      <span
        className={`connection-status ${config.color}`}
      >
        <span
          className="status-dot"
          aria-hidden="true"
        />

        {label}
      </span>

      {/* 데이터 최신성 */}
      <span
        className={isStale ? "stale-label" : "gray"}
      >
        {!state.hasSnapshot
          ? "최신 데이터 미확인"
          : isStale
            ? "마지막 수신 데이터"
            : "데이터 최신"}
      </span>

    </div>
  );
}
