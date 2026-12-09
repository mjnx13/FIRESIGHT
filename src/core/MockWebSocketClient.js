import { mockTemporal } from '../mocks/temporal.js';
import { getMockScenario } from '../mocks/scenarios.js';

// One simulated initial frame only; no real socket or fake continuous detection.
export class MockWebSocketClient {
  constructor(scenario = 'normal') {
    this.scenario = scenario;
    this.handlers = new Set();
    this.connectionStatus = 'DISCONNECTED';
    this.generation = 0;
  }
  subscribe(handler) {
    this.handlers.add(handler);
    return () => this.handlers.delete(handler);
  }
  emit(event) { for (const handler of this.handlers) handler(event); }
  connect() {
    if (this.connectionStatus !== 'DISCONNECTED') return;
    const { devices, alerts } = getMockScenario(this.scenario);
    const generation = ++this.generation;
    this.connectionStatus = 'CONNECTING';
    queueMicrotask(() => {
      if (generation !== this.generation) return;
      this.connectionStatus = 'CONNECTED';
      this.emit({ type: 'CONNECTION_ESTABLISHED' });
      for (const device of devices) {
        if (device.status !== 'ONLINE' || device.camera_status !== 'OK') continue;
        const alert = alerts.find(a => a.device_id === device.device_id && a.status === 'WARN' && a.detection);
        if (!alert) continue;
        this.emit({ type: 'DETECTION', data: { device_id: device.device_id, detected_at: alert.detection.detected_at, detections: [alert.detection], temporal: mockTemporal(alert.event_type) } });
      }
    });
  }
  disconnect() {
    this.generation++;
    this.connectionStatus = 'DISCONNECTED';
  }
}
