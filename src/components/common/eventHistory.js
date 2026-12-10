import { formatTime } from './format.js';
import { parseLastSeen } from './deviceStatus.js';
import { alertView } from './alertDetectionView.js';

// Backend supplies UTC timestamps. Keep fractional precision for ordering,
// but show KST to seconds. Invalid or ambiguous local timestamps are not guessed.
export function eventTime(value) {
  return parseLastSeen(value) === null ? '미확인' : formatTime(value);
}
function fraction(value) {
  return /\.(\d+)(?:Z|\+00:00)$/.exec(value)?.[1] ?? '';
}
export function compareEventAlerts(a, b) {
  const x = parseLastSeen(a.triggeredAt), y = parseLastSeen(b.triggeredAt);
  if (x === null && y !== null) return 1;
  if (y === null && x !== null) return -1;
  if (x !== null && y !== null) {
    if (x !== y) return y - x;
    const af = fraction(a.triggeredAt), bf = fraction(b.triggeredAt);
    const n = Math.max(af.length, bf.length);
    const aa = af.padEnd(n, '0'), bb = bf.padEnd(n, '0');
    if (aa !== bb) return aa < bb ? 1 : -1;
  }
  const aid = String(a.alertId ?? ''), bid = String(b.alertId ?? '');
  return aid < bid ? -1 : aid > bid ? 1 : 0;
}
export function alertFingerprint(alert) {
  return alert ? JSON.stringify([alert.alertId, alert.deviceId, alert.detectionId, alert.eventType,
    alert.status, alert.triggeredAt, alert.clearedAt, alert.acknowledgedAt]) : null;
}
// Keep one display row per Alert ID. Conflicting duplicates are explicitly
// unknown, never silently interpreted as CLEARED. The shared store is unchanged.
export function prepareEventHistory(alerts = []) {
  const unique = new Map();
  const conflicts = new Set();
  let duplicateCount = 0;
  for (const alert of [...alerts].sort(compareEventAlerts)) {
    const id = alert.alertId;
    if (!unique.has(id)) unique.set(id, alert);
    else {
      duplicateCount++;
      if (alertFingerprint(unique.get(id)) !== alertFingerprint(alert)) conflicts.add(id);
    }
  }
  const rows = [...unique.values()].map(a => conflicts.has(a.alertId)
    ? { ...a, status: 'UNKNOWN', alertState: 'UNKNOWN', clearedAt: undefined, acknowledgedAt: undefined, historyConflict: true }
    : a);
  return { rows, duplicateCount, conflictCount: conflicts.size };
}
// D-43: filters are presentation-only and operate on deduplicated history.
export const DEFAULT_EVENT_FILTERS = Object.freeze({
  startDate: '', endDate: '', type: 'ALL', status: 'ALL',
});
const kstDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Seoul', calendar: 'gregory', numberingSystem: 'latn',
  year: 'numeric', month: '2-digit', day: '2-digit',
});

export function eventKstDate(value) {
  const ms = parseLastSeen(value);
  if (ms === null) return null;
  const parts = Object.fromEntries(kstDateFormatter.formatToParts(new Date(ms))
    .map(({ type, value: part }) => [type, part]));
  return `${parts.year.padStart(4, '0')}-${parts.month}-${parts.day}`;
}

function validFilterDate(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
    && !value.startsWith('0000-') && parseLastSeen(`${value}T00:00:00Z`) !== null;
}

export function validateEventFilters(filters = DEFAULT_EVENT_FILTERS) {
  const { startDate, endDate, type, status } = { ...DEFAULT_EVENT_FILTERS, ...filters };
  if ((startDate !== '' && !validFilterDate(startDate)) ||
      (endDate !== '' && !validFilterDate(endDate))) return '유효한 날짜를 입력해 주세요.';
  if (startDate && endDate && startDate > endDate) return '시작 날짜는 종료 날짜보다 늦을 수 없습니다.';
  if (!['ALL', 'FIRE', 'SMOKE'].includes(type) || !['ALL', 'WARN', 'CLEARED'].includes(status)) {
    return '유효한 검색 조건을 선택해 주세요.';
  }
  return null;
}

export function filterEventHistory(history, filters = DEFAULT_EVENT_FILTERS) {
  const { startDate, endDate, type, status } = { ...DEFAULT_EVENT_FILTERS, ...filters };
  const error = validateEventFilters(filters);
  const active = Boolean(startDate || endDate || type !== 'ALL' || status !== 'ALL');
  const totalCount = history.rows.length;
  if (error) return { rows: [], totalCount, active, error };
  const rows = history.rows.filter(alert => {
    if (startDate || endDate) {
      const date = eventKstDate(alert.triggeredAt);
      if (date === null || (startDate && date < startDate) || (endDate && date > endDate)) return false;
    }
    const view = alertView(alert);
    return (type === 'ALL' || view.type.code === type) &&
      (status === 'ALL' || view.lifecycle === status);
  });
  return { rows, totalCount, active, error: null };
}

export function eventRowView(alert) {
  const view = alertView(alert);
  return {
    ...view,
    triggered: eventTime(alert.triggeredAt),
    cleared: alert.clearedAt === null
      ? (view.lifecycle === 'WARN' ? '해제 기록 없음' : '미확인')
      : eventTime(alert.clearedAt),
    acknowledged: view.ack === 'acknowledged' ? '확인 완료' : view.ack === 'unacknowledged' ? '관리자 미확인' : '확인 여부 미수신',
  };
}
export function eventDetailRevision(alert, recoveryRevision = 0) {
  return JSON.stringify([alertFingerprint(alert), recoveryRevision]);
}
export async function loadSelectedDetail(loadDetail, alertId) {
  const detail = await loadDetail(alertId);
  if (!detail || detail.alertId !== alertId) {
    const error = new Error('선택한 경보 ID와 상세 응답 ID가 일치하지 않습니다.');
    error.code = 'DETAIL_ID_MISMATCH';
    throw error;
  }
  return detail;
}
export function detailErrorView(error) {
  const code = error?.code;
  const status = error?.status;
  let title = '상세 정보 조회 실패';
  let message = '잠시 후 다시 조회해 주세요.';
  let retain = true;
  if (status === 404) { title = '경보를 찾을 수 없습니다 (404)'; message = '경보가 삭제되었거나 존재하지 않습니다. 목록을 새로고침한 뒤 다시 확인해 주세요.'; retain = false; }
  else if (status === 401 || status === 403) { title = `접근 권한 오류 (${status})`; message = '인증 및 접근 권한을 확인해 주세요.'; retain = false; }
  else if (code === 'TIMEOUT') { title = '상세 조회 시간 초과'; message = '서버 응답 시간이 초과되었습니다. 연결 상태를 확인하고 다시 시도해 주세요.'; }
  else if (code === 'NETWORK_ERROR') { title = '서버 연결 실패'; message = 'Backend 및 네트워크 연결을 확인해 주세요.'; }
  else if (code === 'INVALID_DATA' || code === 'INVALID_JSON' || code === 'DETAIL_ID_MISMATCH') { title = '상세 응답 데이터 오류'; message = '응답 규격 또는 선택한 경보 ID가 일치하는지 확인해 주세요.'; retain = false; }
  else if (status >= 500) { title = `서버 내부 오류 (${status})`; }
  else if (status) { title = `상세 요청 실패 (${status})`; }
  return { title, message, retain, diagnostic: error?.message ?? String(error) };
}
