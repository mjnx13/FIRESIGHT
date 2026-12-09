
import { Outlet } from "react-router-dom";
import Sidebar from "./Sidebar";
import Header from "./Header";
import { useMonitoring } from "../../core/MonitoringContext";
import { formatTime, isStale } from "../common/format.js";

export default function AppLayout() {
  const { state, refreshData } = useMonitoring();
  const stale = isStale(state);

  return (
    <div className="app-shell">
      <Sidebar />

      <main className="main-layout">
        <Header />

        <div className="page-content">

          {/* Loading Banner */}
          {state.isLoading && (
            <div className="notice loading" role="status">
              {state.hasSnapshot
                ? "관제 데이터를 갱신하는 중입니다."
                : "관제 데이터를 불러오는 중입니다."}
            </div>
          )}

          {/* Error Banner */}
          {state.error && (
            <div className="notice error" role="alert">
              데이터 조회 실패: {state.error}

              <br />

              {state.hasSnapshot
                ? "마지막으로 수신한 데이터를 표시합니다."
                : "현재 경보 및 장치 상태를 확인할 수 없습니다."}
              <button type="button" className="component-button retry-button"
                disabled={state.isLoading} onClick={() => void refreshData()}>
                재시도 (Retry)
              </button>
            </div>
          )}

          {/* Stale Banner */}
          {state.hasSnapshot && stale && (
            <div className="notice stale" role="status">
              최신 데이터가 아닙니다.
              기존 수신 데이터를 표시합니다.

              <br />

              마지막 갱신:
              {" "}
              {formatTime(state.lastSnapshotAt)}
            </div>
          )}

          {/* 초기 데이터 미수신 */}
          {!state.hasSnapshot &&
            !state.isLoading &&
            !state.error && (
              <div className="notice" role="status">
                현재 관제 상태를 확인할 수 없습니다.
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
