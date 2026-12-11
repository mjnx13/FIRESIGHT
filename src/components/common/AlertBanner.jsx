import { Link } from 'react-router-dom';
import ConsoleIcon from './ConsoleIcon.jsx';
import { confidenceText, formatTime } from './format.js';
import { alertView } from './alertDetectionView.js';

function AlertRow({ alert, frames, stale, onSelect, device }) {
  const view = alertView(alert, frames);
  const cleared = view.lifecycle === 'CLEARED';
  return <article className={`alert-entry ${cleared ? 'cleared' : view.type.tone}`}>
    <div className="alert-entry-heading">
      <strong className="signal-title"><ConsoleIcon name={view.type.tone} /><span>{view.type.code} · {view.type.label}{cleared ? ' 경보 해제' : ' 의심 경보'}</span></strong>
      <span className={`monitor-badge ${cleared ? 'cleared' : 'warn'}`}>{view.lifecycle}</span>
    </div>
    <div className="alert-evidence">
      <p className="component-note">{alert.deviceId ?? '장치 미확인'} · 발생 {formatTime(alert.triggeredAt)}</p>
      {cleared && <p className="component-note">해제 {formatTime(alert.clearedAt)}</p>}
      <p className="component-note">탐지 신뢰도: {view.confidence === null ? '미수신 (상세 조회 참조)' : `${confidenceText(view.confidence)} · ${view.confidenceSource === 'MOCK' ? 'Mock 예시' : '일치 탐지 기록'}`}</p>
    </div>
    <div className="alert-entry-heading alert-actions">
      <span className={`monitor-badge ${view.ack === 'acknowledged' ? 'ack' : 'unknown'}`}>{view.ack === 'acknowledged' ? '관리자 확인 완료' : view.ack === 'unacknowledged' ? '관리자 미확인' : '관리자 확인 상태 미확인'}</span>
      {onSelect && <button type="button" className="component-button" onClick={()=>onSelect(alert.alertId)}>상세 보기</button>}
    </div>
    {view.ack === 'acknowledged' && <p className="component-note">확인 {formatTime(alert.acknowledgedAt)}{!cleared && ' · 경보 유지'}</p>}
    {device?.status === 'OFFLINE' && <p className="component-note">장치 오프라인 보고 · 경보 상태는 서버 기록을 따릅니다.</p>}
    {device?.cameraStatus === 'ERROR' && <p className="component-note">카메라 오류 보고 · 탐지 상태 미확인</p>}
    {stale && <p className="component-note">마지막 수신 기록 · 최신 경보 상태 미확인</p>}
  </article>;
}

export default function AlertBanner({ alerts = [], clearedAlerts = [], frames = [], devices = [], hasSnapshot = false, stale = true, showLink = false, onSelect }) {
  const active = alerts.filter(a=>a.status==='WARN');
  const cleared = clearedAlerts.filter(a=>a.status==='CLEARED');
  return <div className="alert-stack">
    <div role="status" className="alert-count">{active.length ? `${stale ? '마지막 수신 활성 경보' : '활성 경보'} ${active.length}건` : !hasSnapshot || stale ? '최신 경보 상태 미확인' : '조회된 활성 경보가 없습니다.'}</div>
    {active.map(alert=><AlertRow key={alert.alertId} alert={alert} frames={frames} stale={stale} onSelect={onSelect} device={devices.find(d=>d.deviceId===alert.deviceId)}/>)}
    {active.length>0 && showLink && <Link className="component-link" to="/monitoring">탐지 근거 보기 →</Link>}
    {cleared.length>0 && <section className="cleared-alerts"><h3>최근 해제 경보</h3>{cleared.map(alert=><AlertRow key={alert.alertId} alert={alert} frames={frames} stale={stale} onSelect={onSelect} device={devices.find(d=>d.deviceId===alert.deviceId)}/>)}</section>}
  </div>;
}
