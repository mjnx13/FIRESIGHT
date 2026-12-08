
import { useEffect } from "react";

import { monitoringData } from "../core/monitoringData.js";
import { useMonitoring } from "../core/MonitoringContext";

import {
  MonitoringService,
  createSnapshotSource,
} from "../core/MonitoringService.js";

import {
  WebSocketClient,
} from "../core/WebSocketClient.js";

import {
  MockWebSocketClient,
} from "../core/MockWebSocketClient.js";

export default function useMonitoringBootstrap() {
  const { dispatch } = useMonitoring();

  useEffect(() => {
    const isMock =
      import.meta.env.VITE_USE_MOCK === "true";

    // Mock / 실제 Backend 통신 객체 선택
    const wsClient = isMock
      ? new MockWebSocketClient(
          import.meta.env.VITE_MOCK_SCENARIO || "normal"
        )
      : new WebSocketClient();

    // MonitoringService 생성
    const service = new MonitoringService(
      createSnapshotSource(monitoringData),
      wsClient,
      dispatch,
      { isMock }
    );

    // 서비스 초기화
    void service.initialize();

    // 컴포넌트 종료 시 자원 정리
    return () => {
      service.dispose();
    };

  }, [dispatch]);
}
