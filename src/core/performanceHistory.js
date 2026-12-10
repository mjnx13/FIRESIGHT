// D-26: one point per distinct backend HEALTH timestamp; bounded in-memory history.
import { parseLastSeen, performanceMetrics, heartbeatWarnSeconds } from '../components/common/deviceStatus.js';
export const HISTORY_LIMIT = 60;
export function markPerformanceGap(history) {
  return Object.fromEntries(Object.entries(history).map(([id, samples]) => [id, markEnd(samples)]));
}
function markEnd(samples) {
  return samples.length ? [...samples.slice(0,-1), {...samples.at(-1), breakAfter:true}] : samples;
}
export function collectPerformance(previous, devices, receivedAt) {
  const received = parseLastSeen(receivedAt);
  const entries = [];
  for (const device of devices) {
    const prior = Object.hasOwn(previous, device.deviceId) ? previous[device.deviceId] : [];
    const timestamp = parseLastSeen(device.lastSeen);
    const last = prior.at(-1);
    if (received === null || timestamp === null || timestamp > received || device.status !== 'ONLINE') {
      entries.push([device.deviceId, markEnd(prior)]);
      continue;
    }
    if (last && timestamp <= last.timestamp) {
      entries.push([device.deviceId, prior]);
      continue;
    }
    const values = Object.fromEntries(performanceMetrics(device).map(metric => [metric.key, metric.value]));
    const sample = { timestamp, reportedAt: device.lastSeen, values, breakBefore: Boolean(last && (last.breakAfter || timestamp - last.timestamp >= heartbeatWarnSeconds()*1000)) };
    entries.push([device.deviceId, [...prior, sample].slice(-HISTORY_LIMIT)]);
  }
  return Object.fromEntries(entries);
}

// Explicitly split null measurements and known breaks; do not interpolate missing samples.
export function chartSegments(history, key) {
  const segments = [];
  let segment = [];
  for (const sample of history) {
    const value = sample.values[key];
    if (sample.breakBefore || !Number.isFinite(value)) {
      if (segment.length) segments.push(segment);
      segment = [];
    }
    if (Number.isFinite(value)) segment.push({ timestamp: sample.timestamp, value });
  }
  if (segment.length) segments.push(segment);
  return segments;
}
