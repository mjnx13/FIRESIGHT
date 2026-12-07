
/**
 * Monitoring Context
 * D-14: React 공통 상태 제공
 */

import {
  createContext,
  useContext,
  useReducer,
  useMemo,
} from "react";

import {
  createInitialState,
  monitoringReducer,
  selectActiveAlerts,
} from "./monitoringReducer";


// 1. Context 생성
const MonitoringContext = createContext(null);


// 2. Provider 정의
export function MonitoringProvider({ children }) {
  const [state, dispatch] = useReducer(
    monitoringReducer,
    undefined,
    createInitialState
  );

  const activeAlerts = useMemo(
    () => selectActiveAlerts(state),
    [state.alerts]
  );

  const value = useMemo(
    () => ({
      state,
      dispatch,
      activeAlerts,
      activeAlertCount: activeAlerts.length,
    }),
    [state, dispatch, activeAlerts]
  );

  return (
    <MonitoringContext.Provider value={value}>
      {children}
    </MonitoringContext.Provider>
  );
}


// 3. 공통 상태 접근 Hook
export function useMonitoring() {
  const context = useContext(MonitoringContext);

  if (!context) {
    throw new Error(
      "useMonitoring must be used within MonitoringProvider."
    );
  }

  return context;
}
