
/**
 * FIRESIGHT - Mock WebSocket
 * D-14 / D-15 Core Integration Test
 */

export class MockWebSocket {
  constructor() {
    this.handlers = new Set();
    this.connectionStatus = "DISCONNECTED";
    this.retryCount = 0;
  }

  // 이벤트 구독
  subscribe(handler) {
    if (typeof handler !== "function") {
      throw new TypeError("handler must be a function");
    }

    this.handlers.add(handler);

    return () => {
      this.handlers.delete(handler);
    };
  }

  // 최초 연결
  connect() {
    if (this.connectionStatus === "CONNECTED") return;

    this.connectionStatus = "CONNECTED";

    console.info("[MockWebSocket] 연결 성공");

    this.emit({
      type: "CONNECTION_ESTABLISHED",
      timestamp: new Date().toISOString(),
    });
  }

  // 수동 연결 종료
  disconnect() {
    this.connectionStatus = "DISCONNECTED";
    this.retryCount = 0;

    console.info("[MockWebSocket] 연결 종료");
  }

  // 테스트 이벤트 발행
  emit(event) {
    for (const handler of this.handlers) {
      handler(event);
    }
  }

  // 통신 장애 시뮬레이션
  simulateConnectionLost() {
    if (this.connectionStatus !== "CONNECTED") return;

    this.connectionStatus = "DISCONNECTED";

    this.emit({
      type: "CONNECTION_LOST",
      timestamp: new Date().toISOString(),
    });
  }

  // 연결 복구 시뮬레이션
  reconnect() {
    if (this.connectionStatus === "CONNECTED") return;

    this.retryCount += 1;
    this.connectionStatus = "CONNECTED";
    this.retryCount = 0;

    this.emit({
      type: "CONNECTION_RESTORED",
      timestamp: new Date().toISOString(),
    });
  }

  // 업무 이벤트 수신 시뮬레이션
  sendEvent(event) {
    if (this.connectionStatus !== "CONNECTED") {
      return false;
    }

    this.emit(event);
    return true;
  }
}
