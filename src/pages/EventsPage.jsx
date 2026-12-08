import { useState } from 'react';
import { useMonitoring } from '../core/MonitoringContext';
import { monitoringData } from '../core/monitoringData.js';
import EventTable from '../components/common/EventTable';
import EventDetailModal from '../components/common/EventDetailModal';
import { isStale } from '../components/common/format.js';

export default function EventsPage() {

  const { state } = useMonitoring();
  const [selectedId, setSelectedId] = useState(null);
  const alerts = [...state.alerts].sort((a,b) => (Date.parse(b.triggeredAt) || 0) - (Date.parse(a.triggeredAt) || 0));
  const selected = alerts.find(a => a.alertId === selectedId);
  const revision = JSON.stringify([selected?.status, selected?.alertState, selected?.clearedAt, selected?.acknowledgedAt]);
  
  return <section><h1>Events</h1><p className="page-description">화염 및 연기 경보 이력 조회</p>
    <div className="panel"><h2>이벤트 이력</h2><EventTable alerts={alerts} hasSnapshot={state.hasSnapshot} onSelect={setSelectedId} /></div>
    {selectedId && <EventDetailModal alertId={selectedId} revision={revision} stale={isStale(state)} loadDetail={monitoringData.getAlertDetail} onClose={() => setSelectedId(null)} />}
  </section>;
}
