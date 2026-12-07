import { Outlet } from "react-router-dom";
import Sidebar from "./Sidebar";
import Header from "./Header";
import { useMonitoring } from "../../core/MonitoringContext";

export default function AppLayout() {
  const { state } = useMonitoring();

  return (
    <div className="app-shell">
      <Sidebar />

      <main className="main-layout">
        <Header />

        <div className="page-content">
          {state.isLoading && (
            <div className="notice" role="status">
              관제 데이터를 불러오는 중입니다.
            </div>
          )}

          {state.error && (
            <div className="notice error" role="alert">
              데이터 조회 실패: {state.error}
            </div>
          )}

          {state.hasSnapshot &&
            state.connectionState.isStale && (
              <div className="notice">
                최신 데이터가 아닙니다.
                기존 수신 데이터를 표시합니다.
              </div>
            )}

          <Outlet />
        </div>

        <footer className="main-footer">
          FIRESIGHT · 연구·교육용 관제 보조 시스템
        </footer>
      </main>
    </div>
  );
}