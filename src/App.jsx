import { lazy, Suspense } from "react";

import {
  Routes,
  Route,
  Navigate,
} from "react-router-dom";

import AppLayout from "./components/layout/AppLayout";

import OverviewPage from "./pages/OverviewPage";
import MonitoringPage from "./pages/MonitoringPage";
import EventsPage from "./pages/EventsPage";
import DevicesPage from "./pages/DevicesPage";
import AnalyticsPage from "./pages/AnalyticsPage";

// Only the Vite development server includes this diagnostic page.
// The constant DEV guard lets the production bundler eliminate the import.
const CoreIntegrationTest = import.meta.env.DEV
  ? lazy(() => import("./components/CoreIntegrationTest.jsx"))
  : null;

export default function App() {

  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route
          index
          element={<Navigate to="/overview" replace />}
        />

        <Route
          path="overview"
          element={<OverviewPage />}
        />

        <Route
          path="monitoring"
          element={<MonitoringPage />}
        />

        <Route
          path="events"
          element={<EventsPage />}
        />

        <Route
          path="devices"
          element={<DevicesPage />}
        />

        <Route
          path="analytics"
          element={<AnalyticsPage />}
        />

        {import.meta.env.DEV && CoreIntegrationTest && (
          <Route
            path="core-test"
            element={
              <Suspense fallback={<p role="status">테스트 화면 로딩 중...</p>}>
                <CoreIntegrationTest />
              </Suspense>
            }
          />
        )}

        <Route
          path="*"
          element={<Navigate to="/overview" replace />}
        />
      </Route>
    </Routes>
  );
}