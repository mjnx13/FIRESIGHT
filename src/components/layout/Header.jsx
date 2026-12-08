
import { Link, useLocation } from "react-router-dom";
import { useMonitoring } from "../../core/MonitoringContext";
import ConnectionStatus from "./ConnectionStatus";

const PAGE_NAMES = {
  "/overview": "Overview",
  "/monitoring": "Monitoring",
  "/events": "Events",
  "/devices": "Devices",
  "/analytics": "Analytics",
};

export default function Header() {
  const { pathname } = useLocation();

  const { state, activeAlertCount } = useMonitoring();

  const isMock =
    import.meta.env.VITE_USE_MOCK === "true";

  const pageName =
    PAGE_NAMES[pathname] ?? "Unknown";

  // 데이터 최신성 판별
  const isStale =
    !state.hasSnapshot ||
    state.connectionState.isStale !== false ||
    state.connectionState.status !== "CONNECTED" ||
    Boolean(state.isLoading) ||
    Boolean(state.error);

  return (
    <header className="header">

      {/* 현재 페이지 */}
      <div className="breadcrumb">
        ADMIN CONSOLE / {pageName}
      </div>

      <div className="header-actions">

        {/* 데이터 출처 */}
        <span className="mode-badge">
          {isMock
            ? "SIMULATED · MOCK"
            : "BACKEND MODE"}
        </span>

        {/* 서버 연결 상태 */}
        <ConnectionStatus />

        {/* 활성 경보 */}
        <Link
          to="/monitoring"
          className={
            activeAlertCount > 0
              ? "alert-link red"
              : "alert-link"
          }
        >
          {state.hasSnapshot
            ? `활성 경보 ${activeAlertCount}건${
                isStale ? " · 마지막 수신" : ""
              }`
            : activeAlertCount > 0
              ? `수신 경보 ${activeAlertCount}건 · 전체 미확인`
              : "경보 상태 미확인"}
        </Link>

      </div>
    </header>
  );
}
