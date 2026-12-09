import { eventType } from './format.js';
import { getDeviceView, parseLastSeen } from './deviceStatus.js';

export function detectionType(value) {
  const type = typeof value === 'string' ? value.toUpperCase() : '';
  if (type === 'FIRE') return { code:'FIRE', label:'화염', tone:'fire' };
  if (type === 'SMOKE') return { code:'SMOKE', label:'연기', tone:'smoke' };
  return { code:'UNKNOWN', label:'유형 미확인', tone:'unknown' };
}
const validConfidence = v => Number.isFinite(v) && v >= 0 && v <= 1;
export function alertView(alert, frames = []) {
  const type = detectionType(eventType(alert));
  const lifecycle = alert.status === 'WARN' || alert.status === 'CLEARED' ? alert.status : 'UNKNOWN';
  const ack = alert.acknowledgedAt === null ? 'unacknowledged'
    : parseLastSeen(alert.acknowledgedAt) !== null ? 'acknowledged' : 'unknown';
  // Never use the latest unrelated frame (even if same device/type) as alert evidence.
  const matched = type.code !== 'UNKNOWN' && alert.detectionId && alert.deviceId ? frames
    .filter(f => f.deviceId === alert.deviceId)
    .flatMap(f => (f.detections ?? []).map(d => ({...d, source:f.source, detectedAt:f.detectedAt})))
    .find(d => d.detectionId === alert.detectionId && detectionType(d.className).code === type.code && validConfidence(d.confidence)) : null;
  return { type, lifecycle, ack, confidence:matched ? matched.confidence : null,
    confidenceSource:matched?.source ?? null, confidenceAt:matched?.detectedAt ?? null };
}
export function recentCleared(alerts, limit=3) {
  return alerts.filter(a=>a.status==='CLEARED').sort((a,b)=>(parseLastSeen(b.clearedAt)??-Infinity)-(parseLastSeen(a.clearedAt)??-Infinity)).slice(0,limit);
}
export function detectionGroups(frame) {
  const rows = Array.isArray(frame?.detections) ? frame.detections : null;
  return ['FIRE','SMOKE'].map(code=>{
    const objects = (rows ?? []).filter(d=>detectionType(d.className).code===code);
    const values = objects.map(d=>d.confidence).filter(validConfidence);
    return { ...detectionType(code), objects, count:objects.length,
      confidence: values.length ? Math.max(...values) : null, received: rows !== null };
  });
}
export function isFrameStale(frame, device, stale, now=Date.now()) {
  if (stale || !device || device.cameraStatus !== 'OK' || device.aiStatus === 'ERROR') return true;
  const view = getDeviceView(device,{stale,now});
  // No detection-rate contract: do not claim a continuous/live feed based on one frame.
  const detectedAt = parseLastSeen(frame.detectedAt);
  return view.lastReported || detectedAt === null || detectedAt > now;
}
