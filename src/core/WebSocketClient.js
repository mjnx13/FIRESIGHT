
/**
 * FIRESIGHT - WebSocketClient
 *
 * Communication Layer
 * D-13: WebSocketClient 기본 구조 구현
 *
 * 관련 기능:
 * FE-02, FE-03, FE-04, FE-08, FE-09, FE-10
 */

export const CONNECTION_STATUS = Object.freeze({
  DISCONNECTED: "DISCONNECTED",
  CONNECTING: "CONNECTING",
  CONNECTED: "CONNECTED",
  RECONNECTING: "RECONNECTING",
});

export const INTERNAL_EVENT = Object.freeze({
  CONNECTION_ESTABLISHED: "CONNECTION_ESTABLISHED",
  CONNECTION_LOST: "CONNECTION_LOST",
  CONNECTION_RETRYING: "CONNECTION_RETRYING",
  CONNECTION_RESTORED: "CONNECTION_RESTORED",
});

const SERVER_EVENTS = new Set(["ALERT", "CLEARED", "HEALTH", "ACKNOWLEDGED", "DETECTION"]);
const isRecord = value => value !== null && typeof value === "object" && !Array.isArray(value);

// Connection lifecycle events are generated locally, never accepted from the server.
export function isServerEvent(message) {
  if (!isRecord(message) || !SERVER_EVENTS.has(message.type)) return false;
  const payload = message.data ?? message.payload;
  if (!isRecord(payload)) return false;
  if (["ALERT", "CLEARED", "ACKNOWLEDGED"].includes(message.type)) {
    const id = payload.alert_id ?? payload.alertId;
    return typeof id === "string" && id.trim().length > 0;
  }
  const id = payload.device_id ?? payload.deviceId;
  return typeof id === "string" && id.trim().length > 0;
}

function validSocketUrl(value) {
  try {
    const url = new URL(value);
    return ["ws:", "wss:"].includes(url.protocol) && !url.username && !url.password && !url.hash
      && !(globalThis.location?.protocol === "https:" && url.protocol === "ws:");
  } catch { return false; }
}

export class WebSocketClient {
  constructor(url = (import.meta.env ?? {}).VITE_WS_URL) {
    // Class Diagram - 기본 속성
    this.url = url;
    this.socket = null;
    this.connectionStatus = CONNECTION_STATUS.DISCONNECTED;
    this.retryCount = 0;

    // 연결 및 구독 관리용 내부 속성
    this.handlers = new Set();
    this.retryTimer = null;
    this.retryDelay = 3000;
    this.isManualDisconnect = false;
    this.hasConnectionLost = false;
  }

  /**
   * WebSocket 서버 연결
   */
  connect() {
    // 서버 주소 검증
    if (!validSocketUrl(this.url)) {
      console.error("[WebSocket] 유효한 ws:// 또는 wss:// 주소가 필요합니다. HTTPS 화면에서는 wss://를 사용하세요.");
      if (this.retryTimer !== null) clearTimeout(this.retryTimer);
      this.retryTimer = null;
      this.connectionStatus = CONNECTION_STATUS.DISCONNECTED;
      this.#emit({ type: INTERNAL_EVENT.CONNECTION_LOST });
      return false;
    }

    // 중복 연결 방지
    if (
      this.socket &&
      this.socket.readyState !== WebSocket.CLOSED
    ) {
      return;
    }

    // 예약된 재연결 제거
    if (this.retryTimer !== null) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }

    this.isManualDisconnect = false;

    this.connectionStatus = this.hasConnectionLost
      ? CONNECTION_STATUS.RECONNECTING
      : CONNECTION_STATUS.CONNECTING;

    console.info("[WebSocket] 연결 시도:", this.url);

    try {
      const socket = new WebSocket(this.url);

      this.socket = socket;

      // 1. 연결 성공
      socket.onopen = () => {
        if (this.socket !== socket) return;

        const wasDisconnected = this.hasConnectionLost;

        this.connectionStatus = CONNECTION_STATUS.CONNECTED;
        this.retryCount = 0;
        this.hasConnectionLost = false;

        console.info("[WebSocket] 연결 성공");

        this.#emit({
          type: wasDisconnected
            ? INTERNAL_EVENT.CONNECTION_RESTORED
            : INTERNAL_EVENT.CONNECTION_ESTABLISHED,
          timestamp: new Date().toISOString(),
        });
      };

      // 2. 실시간 메시지 수신
      socket.onmessage = (event) => {
        if (this.socket !== socket) return;

        let message;

        try {
          message = JSON.parse(event.data);
        } catch (error) {
          console.error(
            "[WebSocket] JSON 파싱 실패:",
            error
          );
          return;
        }

        if (!isServerEvent(message)) {
          console.warn("[WebSocket] 지원하지 않거나 잘못된 서버 메시지 무시");
          return;
        }
        // MonitoringService가 REST의 최신 행을 재조회한다.
        this.#emit(message);
      };

      // 3. 연결 오류
      socket.onerror = (error) => {
        if (this.socket !== socket) return;

        console.error("[WebSocket] 연결 오류:", error);

        // 재연결은 onclose에서 처리
        // onerror와 onclose의 중복 처리 방지
      };

      // 4. 연결 종료
      socket.onclose = (event) => {
        if (this.socket !== socket) return;

        this.socket = null;
        this.connectionStatus =
          CONNECTION_STATUS.DISCONNECTED;

        console.warn(
          "[WebSocket] 연결 종료:",
          event.code,
          event.reason
        );

        // 수동 종료 시 자동 재연결하지 않음
        if (this.isManualDisconnect) {
          return;
        }

        this.#handleConnectionLost();
        this.reconnect();
      };
    } catch (error) {
      this.socket = null;
      this.connectionStatus =
        CONNECTION_STATUS.DISCONNECTED;

      console.error("[WebSocket] 연결 생성 실패:", error);

      this.#handleConnectionLost();
      this.reconnect();
    }
  }

  // D-25: immediate retry cancels a queued retry, but never opens a second socket.
  reconnectNow() {
    if (!validSocketUrl(this.url)) return this.connect() === true;
    if (this.socket && this.socket.readyState !== WebSocket.CLOSED) return false;
    if (this.retryTimer !== null) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
    this.hasConnectionLost = true;
    this.#emit({ type: INTERNAL_EVENT.CONNECTION_RETRYING });
    this.connect();
    return true;
  }

  /**
   * WebSocket 연결 및 재연결 작업 종료
   */
  disconnect() {
    this.isManualDisconnect = true;

    // 예약된 재연결 작업 제거
    if (this.retryTimer !== null) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }

    if (this.socket) {
      const socket = this.socket;

      // 이전 연결에서 발생하는 이벤트 무효화
      this.socket = null;

      socket.onopen = null;
      socket.onmessage = null;
      socket.onerror = null;
      socket.onclose = null;

      if (
        socket.readyState === WebSocket.OPEN ||
        socket.readyState === WebSocket.CONNECTING
      ) {
        socket.close(1000, "Manual disconnect");
      }
    }

    this.connectionStatus =
      CONNECTION_STATUS.DISCONNECTED;

    this.retryCount = 0;
    this.hasConnectionLost = false;

    console.info("[WebSocket] 수동 연결 종료");
  }

  /**
   * 실시간 메시지 및 내부 이벤트 구독
   *
   * @param {Function} handler
   * @returns {Function} 구독 해제 함수
   */
  subscribe(handler) {
    if (typeof handler !== "function") {
      throw new TypeError(
        "[WebSocket] handler는 함수여야 합니다."
      );
    }

    this.handlers.add(handler);

    return () => {
      this.handlers.delete(handler);
    };
  }

  /**
   * WebSocket 자동 재연결
   */
  reconnect() {
    if (this.isManualDisconnect) return;

    // 중복 재연결 타이머 방지
    if (this.retryTimer !== null) return;

    // 기존 연결이 존재하면 재연결하지 않음
    if (
      this.socket &&
      this.socket.readyState !== WebSocket.CLOSED
    ) {
      return;
    }

    this.connectionStatus =
      CONNECTION_STATUS.RECONNECTING;
    this.#emit({ type: INTERNAL_EVENT.CONNECTION_RETRYING });

    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;

      if (this.isManualDisconnect) return;

      this.retryCount += 1;

      console.info(
        `[WebSocket] 재연결 시도: ${this.retryCount}회`
      );

      this.connect();
    }, this.retryDelay);
  }

  /**
   * 통신 장애 내부 이벤트 처리
   */
  #handleConnectionLost() {
    // 동일 장애에 대한 이벤트 중복 발행 방지
    if (this.hasConnectionLost) return;

    this.hasConnectionLost = true;

    this.#emit({
      type: INTERNAL_EVENT.CONNECTION_LOST,
      timestamp: new Date().toISOString(),
    });
  }

  /**
   * 등록된 구독자에게 이벤트 발행
   *
   * @param {Object} event
   */
  #emit(event) {
    for (const handler of this.handlers) {
      try {
        handler(event);
      } catch (error) {
        console.error(
          "[WebSocket] 이벤트 처리 실패:",
          error
        );
      }
    }
  }
}

// 공통 WebSocketClient 인스턴스
export const wsClient = new WebSocketClient();
