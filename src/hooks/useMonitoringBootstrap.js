import { useEffect } from "react";

import { monitoringData } from "../core/monitoringData";
import { useMonitoring } from "../core/MonitoringContext";
import { ACTION_TYPES } from "../core/monitoringReducer";

export default function useMonitoringBootstrap() {
  const { dispatch } = useMonitoring();

  useEffect(() => {
    let cancelled = false;

    async function initialize() {
      const isMock =
        import.meta.env.VITE_USE_MOCK === "true";

      if (!isMock) {
        dispatch({
          type: ACTION_TYPES.SET_ERROR,
          payload: "현재 단계는 Mock 모드만 지원합니다.",
        });

        return;
      }

      dispatch({
        type: ACTION_TYPES.SET_LOADING,
        payload: true,
      });

      dispatch({
        type: ACTION_TYPES.SET_CONNECTION_STATUS,
        payload: {
          status: "CONNECTING",
          isStale: true,
        },
      });

      try {
        const [devices, alerts] = await Promise.all([
          monitoringData.getDevices(),
          monitoringData.getAlerts(),
        ]);

        if (cancelled) return;

        dispatch({
          type: ACTION_TYPES.SET_SNAPSHOT,
          payload: {
            devices,
            alerts,
          },
          meta: {
            receivedAt: new Date().toISOString(),
          },
        });

        dispatch({
          type: ACTION_TYPES.SET_CONNECTION_STATUS,
          payload: {
            status: "CONNECTED",
            isStale: false,
          },
        });
      } catch (error) {
        if (cancelled) return;

        dispatch({
          type: ACTION_TYPES.SET_ERROR,
          payload: error.message,
        });

        dispatch({
          type: ACTION_TYPES.SET_CONNECTION_STATUS,
          payload: {
            status: "DISCONNECTED",
            isStale: true,
          },
        });
      } finally {
        if (!cancelled) {
          dispatch({
            type: ACTION_TYPES.SET_LOADING,
            payload: false,
          });
        }
      }
    }

    initialize();

    return () => {
      cancelled = true;
    };
  }, [dispatch]);
}