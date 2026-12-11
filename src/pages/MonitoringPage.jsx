import { useState } from 'react';
import { useMonitoring } from '../core/MonitoringContext';
import { monitoringData } from '../core/monitoringData.js';
import AlertBanner from '../components/common/AlertBanner';
import DetectionPanel from '../components/common/DetectionPanel';
import EventDetailModal from '../components/common/EventDetailModal';
import { eventDetailRevision } from '../components/common/eventHistory.js';
import { isStale } from '../components/common/format.js';
import { recentCleared } from '../components/common/alertDetectionView.js';
import useMonitoringClock from '../hooks/useMonitoringClock.js';

export default function MonitoringPage() {
  const { state, activeAlerts, isMock } = useMonitoring();
  const [selectedId, setSelectedId] = useState(null);
  const now = useMonitoringClock();
  const stale = isStale(state);
  const alertStale = stale || state.alerts.some(a => !['WARN', 'CLEARED'].includes(a.status));
  const frames = Object.values(state.detections ?? {});
  const selected = state.alerts.find(a => a.alertId === selectedId);
  const revision = eventDetailRevision(selected, state.detailRecoveryRevision);

  return (
    <section className="console-page" aria-labelledby="monitoring-title">
      <header className="page-heading">
        <h1 id="monitoring-title">Monitoring</h1>
        <p className="page-description">실시간 탐지 결과 및 활성 경보</p>
      </header>
      <div className="monitoring-columns">
        <section className="panel">
          <h2>실시간 경보</h2>
          <AlertBanner alerts={activeAlerts} clearedAlerts={recentCleared(state.alerts)} frames={frames}
            devices={state.devices} hasSnapshot={state.hasSnapshot} stale={alertStale} onSelect={setSelectedId} />
        </section>
        <DetectionPanel frames={frames} devices={state.devices} stale={stale} now={now} />
      </div>
      {selectedId && (
        <EventDetailModal alertId={selectedId} revision={revision} stale={alertStale} isMock={isMock}
          loadDetail={monitoringData.getAlertDetail} onClose={() => setSelectedId(null)} />
      )}
    </section>
  );
}
