import { normalizeTemporal } from '../models/temporal.js';
import { ACTION_TYPES } from './monitoringReducer.js';

const STATE_EVENTS = new Set(['ALERT', 'CLEARED', 'HEALTH', 'ACKNOWLEDGED']);
const isId = v => typeof v === 'string' && v.trim().length > 0;
const isRecord = v => v !== null && typeof v === 'object' && !Array.isArray(v);

// monitoringData supplies validated camelCase lists. This adapter's getOverview returns list data, not aggregate counts.
export function createSnapshotSource(monitoringData) {
  return {
    async getOverview() {

      console.log("[TRACE B] createSnapshotSource.getOverview 호출");

      const [devices, alerts] = await Promise.all([
        monitoringData.getDevices(),
        monitoringData.getAlerts(),
      ]);

      return { devices, alerts };
    },
  };
}

// DETECTION is a candidate interface, not a confirmed live server capability.
export function normalizeDetection(payload, source) {
  if (!isRecord(payload)) return null;
  const deviceId = payload.deviceId ?? payload.device_id;
  const detectedAt = payload.detectedAt ?? payload.detected_at;
  if (!isId(deviceId) || typeof detectedAt !== 'string' || !Number.isFinite(Date.parse(detectedAt)) || !Array.isArray(payload.detections)) return null;
  const detections = [];
  for (const row of payload.detections) {
    if (!isRecord(row)) return null;
    const className = row.className ?? row.class_name;
    const { confidence } = row;
    if (typeof className !== 'string' || !['fire', 'smoke'].includes(className.toLowerCase()) || !Number.isFinite(confidence) || confidence < 0 || confidence > 1) return null;
    const bbox = row.bbox ?? row.bbox_xyxy ?? null;
    if (bbox !== null && (!Array.isArray(bbox) || bbox.length !== 4 || !bbox.every(Number.isFinite) || bbox[2] < bbox[0] || bbox[3] < bbox[1])) return null;
    if (source === 'MOCK' && bbox?.some(v => v < 0 || v > 1)) return null;
    detections.push({ detectionId: row.detectionId ?? row.detection_id ?? null, className, confidence, bbox });
  }
  return { deviceId, detectedAt, detections, source, coordinateUnits: source === 'MOCK' ? 'normalized' : null, temporal: normalizeTemporal(payload.temporal) };
}

export class MonitoringService {
  constructor(apiClient, wsClient, dispatch, { isMock = false } = {}) {
    this.apiClient = apiClient;
    this.wsClient = wsClient;
    this.dispatch = dispatch;
    this.isMock = isMock;
    this.initialized = false;
    this.disposed = false;
    this.isConnected = false;
    this.isSyncing = false;
    this.connectionStatus = 'DISCONNECTED';
    this.requested = false;
    this.connectionEpoch = 0;
    this.running = null;
    this.unsubscribe = null;
    this.latestDetections = {};
    this.handleEvent = this.handleEvent.bind(this);
  }

  async initialize() {
    if (this.initialized || this.disposed) return;
    this.initialized = true;
    this.setConnectionStatus('CONNECTING', true);
    try {
      this.unsubscribe = this.wsClient.subscribe(this.handleEvent);
      this.wsClient.connect();
      if (!this.isConnected && this.wsClient.connectionStatus === 'DISCONNECTED') {
        this.setConnectionStatus('DISCONNECTED', true);
      }
    } catch (error) {
      this.setConnectionStatus('DISCONNECTED', true);
      console.warn('[MonitoringService] WebSocket initialization failed', error);
    }
    // REST can still be read when the WebSocket is not yet open.
    return this.running ?? this.refreshData();
  }

  handleEvent(message) {
    if (this.disposed) return;
    let event;
    try { event = typeof message === 'string' ? JSON.parse(message) : message; }
    catch { return; }
    if (!isRecord(event)) return;
    switch (event.type) {
      case 'CONNECTION_RETRYING':
        this.isConnected = false;
        this.setConnectionStatus('RECONNECTING', true);
        return;
      case 'CONNECTION_LOST':
        this.connectionEpoch += 1;
        this.isConnected = false;
        this.latestDetections = {};
        this.setConnectionStatus('DISCONNECTED', true);
        return;
      case 'CONNECTION_ESTABLISHED':
      case 'CONNECTION_RESTORED':
        if (this.isConnected) return;
        this.connectionEpoch += 1;
        this.isConnected = true;
        this.latestDetections = {};
        void this.recoverConnection();
        return;
      default: break;
    }
    if (!this.isConnected) return;
    const payload = event.data ?? event.payload;
    if (!isRecord(payload)) return;
    if (STATE_EVENTS.has(event.type)) {
      const id = event.type === 'HEALTH'
        ? payload.device_id ?? payload.deviceId
        : payload.alert_id ?? payload.alertId;
      if (!isId(id)) return;
      // Refresh canonical REST rows rather than applying partial WS updates without ordering metadata.
      void this.refreshData();
    } else if (event.type === 'DETECTION') {
      const frame = normalizeDetection(payload, this.isMock ? 'MOCK' : 'BACKEND');
      if (!frame) return;
      this.latestDetections = { ...this.latestDetections, [frame.deviceId]: frame };
      this.dispatch({ type: ACTION_TYPES.UPDATE_DETECTION, payload: frame, meta: { receivedAt: new Date().toISOString() } });
    }
  }

  refreshData() {
    if (this.disposed) return Promise.resolve(false);
    this.requested = true;
    if (this.running) return this.running;
    this.isSyncing = true;
    this.dispatch({ type: ACTION_TYPES.SET_LOADING, payload: true });
    this.dispatch({ type: ACTION_TYPES.SET_ERROR, payload: null });
    if (this.isConnected) this.setConnectionStatus('SYNCING', true);
    // Serialize refreshes; events arriving mid-request request one follow-up read.
    this.running = Promise.resolve().then(async () => {
      let success = false;
      while (this.requested && !this.disposed) {
        this.requested = false;
        const epoch = this.connectionEpoch;
        try {
          const snapshot = await this.apiClient.getOverview();
          console.log("[TRACE] Snapshot:", snapshot);
          console.log("[TRACE] devices 배열:", Array.isArray(snapshot?.devices));
          console.log("[TRACE] alerts 배열:", Array.isArray(snapshot?.alerts));
          if (this.disposed) return false;
          if (epoch !== this.connectionEpoch) { success = false; continue; }
          if (
            !Array.isArray(snapshot?.devices) ||
            !Array.isArray(snapshot?.alerts)
          ) {
            console.error("[TRACE ERROR] 잘못된 Snapshot:", snapshot);
            console.error("[TRACE ERROR] API Client:", this.apiClient);
            console.trace("[TRACE ERROR] 호출 경로");

            debugger;

            throw new Error('Invalid monitoring snapshot.');
          }

          console.log("[TRACE PASS] Snapshot 검증 통과");
          this.dispatch({
            type: ACTION_TYPES.SET_SNAPSHOT,
            payload: {
              ...snapshot,
              detections: { ...this.latestDetections },
              performance: Object.fromEntries(snapshot.devices.map(d => [d.deviceId, {
                deviceId: d.deviceId, lastSeen: d.lastSeen ?? null,
                inferenceFps: d.inferenceFps ?? null, cpuUsage: d.cpuUsage ?? null,
                memoryUsage: d.memoryUsage ?? null, temperature: d.temperature ?? null,
              }])),
            },
            meta: { receivedAt: new Date().toISOString() },
          });
          success = true;
          // SET_SNAPSHOT clears isLoading in the existing reducer.
          if (this.requested) this.dispatch({ type: ACTION_TYPES.SET_LOADING, payload: true });
        } catch (error) {
          console.error("[TRACE ERROR]", error);
          console.error("[TRACE STACK]", error.stack);
          if (this.disposed) return false;
          if (epoch !== this.connectionEpoch) { success = false; continue; }
          success = false;
          this.dispatch({ type: ACTION_TYPES.SET_ERROR, payload: error instanceof Error ? error.message : String(error) });
        }
      }
      return success;
    }).then(success => {
      if (!this.disposed) {
        this.running = null;
        this.isSyncing = false;
        this.dispatch({ type: ACTION_TYPES.SET_LOADING, payload: false });
        this.setConnectionStatus(this.isConnected ? (success ? 'CONNECTED' : 'SYNCING') : this.connectionStatus, !this.isConnected || !success);
        // If a request arrived between the drain and finalization, do not lose it.
        if (this.requested) void this.refreshData();
      }
      return success;
    });
    return this.running;
  }

  // D-25: REST retry and transport retry are distinct; recovery always re-reads REST.
  retryData() {
    if (this.disposed) return Promise.resolve(false);
    return this.running ?? this.refreshData();
  }

  reconnectNow() {
    if (this.disposed || this.isConnected) return false;
    return this.wsClient.reconnectNow?.() ?? false;
  }

  recoverConnection() {
    if (this.disposed) return Promise.resolve(false);
    this.setConnectionStatus('SYNCING', true);
    return this.refreshData();
  }

  setConnectionStatus(status, isStale) {
    this.connectionStatus = status;
    if (!this.disposed) this.dispatch({ type: ACTION_TYPES.SET_CONNECTION_STATUS, payload: { status, isStale } });
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.requested = false;
    this.unsubscribe?.();
    this.unsubscribe = null;
    this.wsClient.disconnect();
    this.latestDetections = {};
    this.isConnected = false;
    this.isSyncing = false;
  }
}
