import { Link } from 'react-router-dom';
import { eventType, formatTime } from './format.js';

export default function AlertBanner({ alerts = [], hasSnapshot = false, stale = true, showLink = false }) {

  if (!alerts.length) return <div className="notice" role="status">{!hasSnapshot || stale ? '최신 경보 상태 미확인' : '조회된 활성 경보가 없습니다.'}</div>;
  
  return <div className="alert-banner" role="status">
    <strong>⚠ {hasSnapshot ? '활성 경보' : '수신 경보'} {alerts.length}건{stale ? ' · 마지막 수신 / 전체 최신 상태 미확인' : ''}</strong>
    {alerts.map(alert => <div key={alert.alertId} className="alert-summary">
      <strong>{eventType(alert)} · WARN</strong><p>{alert.deviceId ?? '장치 미확인'} · {formatTime(alert.triggeredAt)}</p>
      <small>{alert.acknowledgedAt ? '관리자 확인 완료 (경보 유지)' : '관리자 확인 정보 없음'}</small>
    </div>)}
    {showLink && <Link className="component-link" to="/monitoring">탐지 근거 보기 →</Link>}
  </div>;
}
