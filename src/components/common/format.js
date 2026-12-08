const formatter = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
export function formatTime(value) {
  if (typeof value !== 'string' || !Number.isFinite(Date.parse(value))) return '미확인';
  return formatter.format(new Date(value)) + ' (KST)';
}
export function eventType(alert) {
  const type = alert.eventType ?? alert.type ?? alert.alertType;
  return typeof type === 'string' && type.trim() ? type.toUpperCase() : 'N/A';
}
export const alertStatus = alert => alert.alertState ?? alert.status ?? 'UNKNOWN';
export const isStale = state => !state.hasSnapshot || state.connectionState?.isStale !== false || state.connectionState?.status !== 'CONNECTED' || Boolean(state.isLoading || state.error);
export const measurement = (value, unit = '') => typeof value === 'number' && Number.isFinite(value) ? `${value}${unit}` : 'N/A';
export const confidenceText = v => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1 ? `${(v * 100).toFixed(1)}%` : 'N/A';
