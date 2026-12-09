import { getHeartbeat } from './deviceStatus.js';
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

// Summarize reported monitoring state, never infer absence of fire.
export function getOverviewStatus(state, now = Date.now()) {
  if (state.error || (state.connectionState?.status === 'DISCONNECTED' && state.hasSnapshot)) {
    return { label: '관제 장애', tone: 'error', description: '최신 상태를 확인할 수 없습니다. 마지막 수신 경보는 유지됩니다.' };
  }
  if (isStale(state)) return { label: '미확인', tone: 'stale', description: '초기 조회 또는 데이터 동기화가 완료되지 않았습니다.' };
  if (state.alerts.some(a => a.status === 'WARN')) return { label: '활성 경보', tone: 'error', description: '서버에서 수신한 활성 경보가 있습니다. 경보 내역을 확인하세요.' };
  if (state.devices.some(d => ['OFFLINE', 'ERROR'].includes(d.status) || d.cameraStatus === 'ERROR' || d.aiStatus === 'ERROR')) return { label: '장치 장애', tone: 'error', description: '서버에서 보고한 장치 또는 카메라·AI 오류가 있습니다.' };
  if (!state.devices.length || state.devices.some(d => d.status !== 'ONLINE' || d.cameraStatus !== 'OK' || getHeartbeat(d.lastSeen, now).kind !== 'current') || state.alerts.some(a => !['WARN', 'CLEARED'].includes(a.status))) return { label: '미확인', tone: 'stale', description: '등록 장치가 없거나 일부 상태 정보가 확인되지 않았습니다.' };
  return { label: '관제 데이터 정상 수신', tone: 'normal', description: '최근 조회에서 활성 경보 및 보고된 장치 오류가 없습니다. AI 실행 상태는 별도 확인이 필요합니다.' };
}
