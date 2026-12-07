
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import App from "./App.jsx";
import "./index.css";

import {
  MonitoringProvider,
} from "./core/MonitoringContext.jsx";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <MonitoringProvider>
      <App />
    </MonitoringProvider>
  </StrictMode>
);
