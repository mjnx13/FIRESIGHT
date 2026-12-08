
/**
 * Monitoring Service
 * D-15: 데이터 검증 및 이벤트 처리
 */

import {
  ACTION_TYPES,
} from "./monitoringReducer.js";

const EVENT_TYPES = new Set([
  "ALERT",
  "CLEARED",
  "DETECTION",
  "HEALTH",
  "CONNECTION_ESTABLISHED",
  "CONNECTION_LOST",
  "CONNECTION_RESTORED",
]);

export class MonitoringService {
  constructor(apiClient, wsClient, dispatch) {
    this.apiClient = apiClient;
    this.wsClient = wsClient;
    this.dispatch = dispatch;

    this.unsubscribe = null;
    this.initialized = false;
    this.disposed = false;

    this.isSyncing = false;
    this.isConnected = false;
    this.eventBuffer = [];

    // 이전 API 요청 결과 반영 방지
    this.requestVersion = 0;

    this.handleEvent = this.handleEvent.bind(this);
  }

  // 1. 서비스 초기화
  async initialize() {
    if (this.initialized || this.disposed) {
      return;
    }

    this.initialized = true;
    this.isSyncing = true;

    this.setConnectionStatus("CONNECTING", true);

    try {
      this.unsubscribe = this.wsClient.subscribe(
        this.handleEvent
      );

      this.wsClient.connect();

      await this.refreshData();
    } catch (error) {
      if (this.disposed) return;

      this.dispatch({
        type: ACTION_TYPES.SET_ERROR,
        payload: error.message,
      });

      this.setConnectionStatus(
        "DISCONNECTED",
        true
      );

      this.isSyncing = false;
    }
  }

  // 2. 수신 이벤트 처리
  handleEvent(message) {
    if (this.disposed) return;

    let event;

    try {
      event =
        typeof message === "string"
          ? JSON.parse(message)
          : message;
    } catch (error) {
      console.warn(
        "[MonitoringService] Invalid JSON",
        error
      );
      return;
    }

    if (!this.validateEvent(event)) {
      console.warn(
        "[MonitoringService] Invalid event",
        event
      );
      return;
    }

    // 내부 통신 이벤트는 즉시 처리
    switch (event.type) {
      case "CONNECTION_LOST":
        this.isConnected = false;
        this.requestVersion += 1;
        this.isSyncing = false;

        this.dispatch({
          type: ACTION_TYPES.SET_LOADING,
          payload: false,
        });

        this.setConnectionStatus(
          "DISCONNECTED",
          true
        );
        return;

      case "CONNECTION_RESTORED":
        this.isConnected = true;
        void this.recoverConnection();
        return;

      default:
        break;

      case "CONNECTION_ESTABLISHED":
        this.isConnected = true;
        void this.recoverConnection();
        return;
    }

    // 초기 조회 및 재동기화 중 이벤트 임시 저장
    if (this.isSyncing) {
      this.eventBuffer.push(event);
      return;
    }

    if (!this.isConnected) return;

    this.applyEvent(event);
  }

  // 3. 기본 이벤트 검증
  validateEvent(event) {
    if (
      !event ||
      typeof event !== "object" ||
      !EVENT_TYPES.has(event.type)
    ) {
      return false;
    }

    if (
      event.type === "CONNECTION_ESTABLISHED" ||
      event.type === "CONNECTION_LOST" ||
      event.type === "CONNECTION_RESTORED"
    ) {
      return true;
    }

    const { payload, eventId } = event;

    if (
      !payload ||
      typeof payload !== "object" ||
      Array.isArray(payload)
    ) {
      return false;
    }

    const validId = (value) =>
      typeof value === "string" &&
      value.trim().length > 0;

    switch (event.type) {
      case "ALERT":
      case "CLEARED":
        return (
          validId(eventId) &&
          validId(payload.alertId) &&
          validId(payload.deviceId)
        );

      case "DETECTION":
      case "HEALTH":
        return validId(payload.deviceId);

      default:
        return false;
    }
  }

  // 4. 이벤트 유형별 상태 갱신
  applyEvent(event) {
    const { type, payload, eventId } = event;

    const meta = {
      eventId,
      receivedAt: new Date().toISOString(),
    };

    switch (type) {
      case "ALERT":
      case "CLEARED":
        this.dispatch({
          type: ACTION_TYPES.UPSERT_ALERT,
          payload: {
            ...payload,
            eventId,
            status:
              type === "ALERT"
                ? "WARN"
                : "CLEARED",
          },
          meta,
        });
        break;

      case "DETECTION":
        this.dispatch({
          type: ACTION_TYPES.UPDATE_DETECTION,
          payload,
          meta,
        });
        break;

      case "HEALTH": {
        const { performance, ...device } = payload;

        this.dispatch({
          type: ACTION_TYPES.UPDATE_HEALTH,
          payload: {
            device,
            performance,
          },
          meta,
        });
        break;
      }

      default:
        break;
    }
  }

  // 5. REST API 최신 데이터 조회
  async refreshData() {
    if (this.disposed) return false;

    const version = ++this.requestVersion;

    this.isSyncing = true;

    this.dispatch({
      type: ACTION_TYPES.SET_LOADING,
      payload: true,
    });

    this.dispatch({
      type: ACTION_TYPES.SET_ERROR,
      payload: null,
    });

    try {
      const snapshot = await this.apiClient.getSnapshot();

      if (
        this.disposed ||
        version !== this.requestVersion
      ) {
        return false;
      }

      // 임시 Snapshot 검증
      if (
        !snapshot ||
        !Array.isArray(snapshot.devices) ||
        !Array.isArray(snapshot.alerts)
      ) {
        throw new Error(
          "Invalid monitoring snapshot."
        );
      }

      this.dispatch({
        type: ACTION_TYPES.SET_SNAPSHOT,
        payload: snapshot,
        meta: {
          receivedAt: new Date().toISOString(),
        },
      });

      // TODO(D-33, D-34):
      // 서버 순번/버전 기반 Snapshot 병합 구현
      this.flushEventBuffer();

      if (this.isConnected) {
        this.setConnectionStatus(
          "CONNECTED",
          false
        );
      }

      return true;
    } catch (error) {
      if (
        this.disposed ||
        version !== this.requestVersion
      ) {
        return false;
      }

      this.dispatch({
        type: ACTION_TYPES.SET_ERROR,
        payload: error.message,
      });

      this.setConnectionStatus(
        this.isConnected
          ? "SYNCING"
          : "DISCONNECTED",
        true
      );

      // 기존 데이터 보존
      // 실패 시 버퍼는 다음 재조회까지 유지
      return false;
    } finally {
      if (
        !this.disposed &&
        version === this.requestVersion
      ) {
        this.isSyncing = false;

        this.dispatch({
          type: ACTION_TYPES.SET_LOADING,
          payload: false,
        });
      }
    }
  }

  // 6. 연결 복구 후 데이터 동기화
  async recoverConnection() {
    if (this.disposed) return false;

    this.setConnectionStatus("SYNCING", true);

    return this.refreshData();
  }

  // 7. 임시 저장 이벤트 반영
  flushEventBuffer() {
    const events = this.eventBuffer.splice(0);

    for (const event of events) {
      this.applyEvent(event);
    }
  }

  // 8. 통신 상태 변경
  setConnectionStatus(status, isStale) {
    this.dispatch({
      type: ACTION_TYPES.SET_CONNECTION_STATUS,
      payload: {
        status,
        isStale,
      },
    });
  }

  // 9. 서비스 종료 및 자원 정리
  dispose() {
    if (this.disposed) return;

    this.disposed = true;
    this.requestVersion += 1;

    if (typeof this.unsubscribe === "function") {
      this.unsubscribe();
    }

    this.unsubscribe = null;

    this.wsClient.disconnect();

    this.eventBuffer = [];
    this.initialized = false;
    this.isConnected = false;
    this.isSyncing = false;
  }
}
