import { collectPerformance, markPerformanceGap } from './performanceHistory.js';


/**
 * Monitoring Reducer
 * D-14: 관리자 관제 공통 상태 관리
 */

// 1. Action Type 정의
export const ACTION_TYPES = {
  SET_LOADING: "SET_LOADING",
  SET_ERROR: "SET_ERROR",
  SET_SNAPSHOT: "SET_SNAPSHOT",
  UPSERT_ALERT: "UPSERT_ALERT",
  UPDATE_DEVICE: "UPDATE_DEVICE",
  UPDATE_DETECTION: "UPDATE_DETECTION",
  CLEAR_DETECTIONS: "CLEAR_DETECTIONS",
  UPDATE_PERFORMANCE: "UPDATE_PERFORMANCE",
  UPDATE_HEALTH: "UPDATE_HEALTH",
  SET_CONNECTION_STATUS: "SET_CONNECTION_STATUS",
  RESET_STATE: "RESET_STATE",
};

// 2. 초기 상태 정의
export const createInitialState = () => ({
  devices: [],
  alerts: [],
  detections: {},
  // D-33: retain last accepted timestamp even when visible frames are cleared.
  detectionWatermarks: {},
  performance: {},
  performanceHistory: {},

  connectionState: {
    status: "DISCONNECTED",
    isStale: true,
  },

  // D-23: refresh open details after a real connection recovery, not each HEALTH sync.
  detailRecoveryRevision: 0,
  detailRecoveryPending: true,
  lastUpdatedAt: null,
  lastSnapshotAt: null,
  processedEventIds: new Set(),

  isLoading: false,
  error: null,
  hasSnapshot: false,
});

export const initialState = createInitialState();

// 3. 공통 데이터 추가 및 갱신 함수
function upsertById(items, data, key) {
  const exists = items.some(
    (item) => item[key] === data[key]
  );

  if (!exists) {
    return [...items, data];
  }

  return items.map((item) =>
    item[key] === data[key]
      ? { ...item, ...data }
      : item
  );
}

// D-33: compare event time, not arrival time. Preserve sub-millisecond precision
// and treat equivalent timezone offsets as the same instant.
function detectionTimeKey(value) {
  if (typeof value !== 'string') return null;
  const match = /^(\d{4}-\d{2}-\d{2})T((?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d)(?:\.(\d+))?(Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.exec(value);
  if (!match) return null;
  const [, day, time, fraction = '', zone] = match;
  const dayMs = Date.parse(`${day}T00:00:00Z`);
  if (!Number.isFinite(dayMs) || new Date(dayMs).toISOString().slice(0, 10) !== day) return null;
  const wholeMs = Date.parse(`${day}T${time}${zone}`);
  if (!Number.isFinite(wholeMs)) return null;
  return { wholeMs, fraction: fraction.replace(/0+$/, '') };
}

export function isNewerDetection(detectedAt, previousAt) {
  const next = detectionTimeKey(detectedAt);
  if (!next) return false;
  if (previousAt == null) return true;
  const previous = detectionTimeKey(previousAt);
  if (!previous) return true;
  return next.wholeMs > previous.wholeMs ||
    (next.wholeMs === previous.wholeMs && next.fraction > previous.fraction);
}

// 4. Reducer
export function monitoringReducer(state, action) {
  const { type, payload, meta } = action;

  const eventId = meta?.eventId;
  const updatedAt = meta?.receivedAt;

  // 이미 처리한 이벤트는 무시
  if (
    eventId &&
    state.processedEventIds.has(eventId)
  ) {
    return state;
  }

  let nextState;

  switch (type) {
    case ACTION_TYPES.SET_LOADING:
      return {
        ...state,
        isLoading: payload,
      };

    case ACTION_TYPES.SET_ERROR:
      return {
        ...state,
        error: payload,
        performanceHistory: payload ? markPerformanceGap(state.performanceHistory ?? {}) : state.performanceHistory,
      };

    case ACTION_TYPES.SET_SNAPSHOT:
      return {
        ...state,
        devices: payload.devices,
        alerts: payload.alerts,
        // REST snapshots contain devices/alerts, never live detection frames.
        detections: state.detections,
        performance:
          payload.performance ?? state.performance,
        performanceHistory: collectPerformance(state.performanceHistory ?? {}, payload.devices, updatedAt, state.performanceBreak),
              lastUpdatedAt:
          updatedAt ?? state.lastUpdatedAt,
        lastSnapshotAt: updatedAt ?? state.lastSnapshotAt,
        isLoading: false,
        hasSnapshot: true,
        error: null,
      };

    case ACTION_TYPES.UPSERT_ALERT:
      nextState = {
        ...state,
        alerts: upsertById(
          state.alerts,
          payload,
          "alertId"
        ),
      };
      break;

    case ACTION_TYPES.UPDATE_DEVICE:
      nextState = {
        ...state,
        devices: upsertById(
          state.devices,
          payload,
          "deviceId"
        ),
      };
      break;

    case ACTION_TYPES.CLEAR_DETECTIONS:
      // Reconnect: do not present a cached frame as newly received.
      // Keep the timestamp watermark to reject delayed/replayed frames.
      return { ...state, detections: {} };

    case ACTION_TYPES.UPDATE_DETECTION: {
      const deviceId = payload?.deviceId;
      if (typeof deviceId !== 'string' || !deviceId.trim()) return state;
      const watermarks = state.detectionWatermarks ?? {};
      const previousAt = Object.hasOwn(watermarks, deviceId)
        ? watermarks[deviceId] : null;
      if (!isNewerDetection(payload.detectedAt, previousAt)) return state;
      nextState = {
        ...state,
        detections: { ...state.detections, [deviceId]: payload },
        detectionWatermarks: { ...watermarks, [deviceId]: payload.detectedAt },
      };
      break;
    }

    case ACTION_TYPES.UPDATE_PERFORMANCE:
      nextState = {
        ...state,
        performance: {
          ...state.performance,
          [payload.deviceId]: payload,
        },
      };
      break;

    case ACTION_TYPES.UPDATE_HEALTH:
      nextState = {
        ...state,
        devices: upsertById(
          state.devices,
          payload.device,
          "deviceId"
        ),
        performance: payload.performance
          ? {
              ...state.performance,
              [payload.device.deviceId]:
                payload.performance,
            }
          : state.performance,
      };
      break;

    case ACTION_TYPES.SET_CONNECTION_STATUS: {
      const pending = state.detailRecoveryPending || ["DISCONNECTED", "CONNECTING", "RECONNECTING"].includes(payload.status);
      const recovered = pending && payload.status === "CONNECTED" && payload.isStale === false;
      return {
        ...state,
        performanceHistory: ["DISCONNECTED", "RECONNECTING"].includes(payload.status) ? markPerformanceGap(state.performanceHistory ?? {}) : state.performanceHistory,
        detailRecoveryRevision: (state.detailRecoveryRevision ?? 0) + (recovered ? 1 : 0),
        detailRecoveryPending: pending && !recovered,
        connectionState: {
          ...state.connectionState,
          ...payload,
        },
      };

    }

    case ACTION_TYPES.RESET_STATE:
      return createInitialState();

    default:
      return state;
  }

  // 처리한 Event ID 기록
  const processedEventIds = new Set(
    state.processedEventIds
  );

  if (eventId) {
    processedEventIds.add(eventId);
  }

  return {
    ...nextState,
    processedEventIds,
    lastUpdatedAt:
      updatedAt ?? state.lastUpdatedAt,
  };
}

// 5. 활성 경보 조회 Selector
export function selectActiveAlerts(state) {
  return state.alerts.filter(
    (alert) => alert.status === "WARN"
  );
}
