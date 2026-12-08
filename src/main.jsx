import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";

import App from "./App.jsx";
import { MonitoringProvider } from "./core/MonitoringContext";

import "./styles/global.css";
import "./styles/components.css"

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <BrowserRouter>
      <MonitoringProvider>
        <App />
      </MonitoringProvider>
    </BrowserRouter>
  </StrictMode>
);