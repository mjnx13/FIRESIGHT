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

  const pageName = PAGE_NAMES[pathname] ?? "Unknown";

  return (
    <header className="header">
      <div className="breadcrumb">
        ADMIN CONSOLE / {pageName}
      </div>

      <div className="header-actions">
        {isMock && (
          <span className="mode-badge">
            SIMULATED · MOCK
          </span>
        )}

        <ConnectionStatus />

        <Link
          to="/monitoring"
          className={
            activeAlertCount > 0
              ? "alert-link red"
              : "alert-link"
          }
        >
          {state.hasSnapshot
            ? `활성 경보 ${activeAlertCount}건`
            : "경보 상태 미확인"}
        </Link>
      </div>
    </header>
  );
}