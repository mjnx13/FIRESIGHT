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

import useMonitoringBootstrap from "./hooks/useMonitoringBootstrap";
import CoreIntegrationTest from "./components/CoreIntegrationTest.jsx";

export default function App() {
  useMonitoringBootstrap();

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

        <Route
          path="core-test"
          element={<CoreIntegrationTest />}
        />

        <Route
          path="*"
          element={<Navigate to="/overview" replace />}
        />
      </Route>
    </Routes>
  );
}