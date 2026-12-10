
import {
  createContext,
  useContext,
  useReducer,
  useMemo,
  useEffect,
  useRef,
  useCallback,
} from "react";

import {
  createInitialState,
  monitoringReducer,
  selectActiveAlerts,
} from "./monitoringReducer.js";

import { apiClient } from "../core/ApiClient.js";
import { monitoringData } from "../core/monitoringData.js";
import { MonitoringService, createSnapshotSource } from "../core/MonitoringService.js";
import { WebSocketClient } from "../core/WebSocketClient.js";
import { MockWebSocketClient } from "./MockWebSocketClient.js";

// 1. Context 생성
const MonitoringContext = createContext(null);

// 2. Provider 정의
export function MonitoringProvider({ children }) {
  const [state, dispatch] = useReducer(
    monitoringReducer,
    undefined,
    createInitialState
  );

  const serviceRef = useRef(null);

  // 3. 서비스 생명주기 관리
  useEffect(() => {
    const socket = apiClient.useMock
      ? new MockWebSocketClient(import.meta.env.VITE_MOCK_SCENARIO || "normal")
      : new WebSocketClient();

    const service = new MonitoringService(
      createSnapshotSource(monitoringData),
      socket,
      dispatch,
      { isMock: apiClient.useMock }
    );

    serviceRef.current = service;

    void service.initialize();

    // Provider 종료 시 서비스 정리
    return () => {
      service.dispose();

      if (serviceRef.current === service) {
        serviceRef.current = null;
      }
    };
  }, [dispatch]);

  // 4. 수동 데이터 새로고침
  const refreshData = useCallback(() => {
    return serviceRef.current?.retryData();
  }, []);

  const reconnectNow = useCallback(() => serviceRef.current?.reconnectNow(), []);

  // 5. 활성 경보 Selector
  const activeAlerts = useMemo(
    () => selectActiveAlerts(state),
    [state.alerts]
  );

  // 6. Context 공통 데이터
  const value = useMemo(
    () => ({
      state,
      dispatch,
      activeAlerts,
      activeAlertCount: activeAlerts.length,
      refreshData,
      reconnectNow,
      isMock: apiClient.useMock,
    }),
    [state, dispatch, activeAlerts, refreshData, reconnectNow]
  );

  return (
    <MonitoringContext.Provider value={value}>
      {children}
    </MonitoringContext.Provider>
  );
}

// 7. 공통 상태 접근 Hook
export function useMonitoring() {
  const context = useContext(MonitoringContext);

  if (!context) {
    throw new Error(
      "useMonitoring must be used within MonitoringProvider."
    );
  }

  return context;
}
