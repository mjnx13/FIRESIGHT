import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMonitoring } from '../core/MonitoringContext';
import { monitoringData } from '../core/monitoringData.js';

import StatusCard from '../components/common/StatusCard';
import AlertBanner from '../components/common/AlertBanner';
import DeviceCard from '../components/common/DeviceCard';
import EventTable from '../components/common/EventTable';
import EventDetailModal from '../components/common/EventDetailModal';

import useMonitoringClock from '../hooks/useMonitoringClock.js';
import { isDeviceConnectionKnown } from '../components/common/deviceStatus.js';
import { formatTime, isStale, getOverviewStatus } from '../components/common/format.js';

export default function OverviewPage() {

  const { state, activeAlerts, activeAlertCount, isMock } = useMonitoring();
  const [selectedId, setSelectedId] = useState(null);
  const { devices, alerts, hasSnapshot } = state;

  const now = useMonitoringClock();
  const stale = isStale(state);
  const connectionKnown = devices.every(d => isDeviceConnectionKnown(d, now));
  const system = getOverviewStatus(state, now);
  const alertStateUnknown = alerts.some(a => !['WARN', 'CLEARED'].includes(a.status));
  const recentAlerts = [...alerts].sort((a,b) => (Date.parse(b.triggeredAt) || 0) - (Date.parse(a.triggeredAt) || 0)).slice(0,5);
  const selected = alerts.find(a => a.alertId === selectedId);
  const revision = JSON.stringify([selected?.status, selected?.alertState, selected?.clearedAt, selected?.acknowledgedAt]);

  return <section><h1>Overview</h1><p className="page-description">전체 시스템 및 최근 위험 이벤트 요약</p>

    <div className={`notice overview-status ${system.tone}`} role="status">
      <strong>시스템 상태 · {system.label}</strong>
      <p>{system.description}</p>
    </div>
    <AlertBanner alerts={activeAlerts} frames={Object.values(state.detections ?? {})} devices={devices} onSelect={setSelectedId} hasSnapshot={hasSnapshot} stale={stale || alertStateUnknown} showLink />
    <div className="kpi-grid">
      <StatusCard label="등록 장치" value={`${devices.length}대`} known={hasSnapshot} note={!hasSnapshot ? '미수신' : stale ? '마지막 수신' : null} />
      <StatusCard label="연결 장치" value={`${devices.filter(d => d.status === 'ONLINE').length}대`} known={hasSnapshot && !stale && connectionKnown} note={stale ? '최신 상태 미확인' : !connectionKnown ? '장치 연결 상태 미확인 / 지연' : null} />
      <StatusCard label="활성 경보" value={`${activeAlertCount}건`} known={hasSnapshot && (!alertStateUnknown || activeAlertCount > 0)} tone={activeAlertCount > 0 ? 'red' : ''} note={alertStateUnknown ? '일부 경보 상태 미확인' : stale && hasSnapshot ? '마지막 수신 · 최신 경보 미확인' : null} />
      <StatusCard label="조회 경보" value={`${alerts.length}건`} known={hasSnapshot} note={stale && hasSnapshot ? '마지막 수신' : null} />
    </div>
    <div className="overview-columns">
      <div className="panel"><div className="detail-heading"><h2>최근 이벤트</h2><Link to="/events" className="component-link">전체 보기</Link></div><EventTable alerts={recentAlerts} hasSnapshot={hasSnapshot} onSelect={setSelectedId} /></div>
      <div>{devices.length ? <DeviceCard device={devices[0]} stale={stale} now={now} isMock={isMock} /> : <div className="panel"><h2>장치 상태</h2><p>{hasSnapshot ? '등록된 장치가 없습니다.' : '장치 상태 미확인'}</p></div>}{devices.length > 1 && <Link to="/devices" className="component-link">전체 장치 보기</Link>}</div>
    </div>
    <p className="component-note">마지막 관제 데이터 갱신: {formatTime(state.lastSnapshotAt)}</p>

    {selectedId && <EventDetailModal alertId={selectedId} revision={revision} stale={stale} loadDetail={monitoringData.getAlertDetail} onClose={() => setSelectedId(null)} />}
  </section>;
}
