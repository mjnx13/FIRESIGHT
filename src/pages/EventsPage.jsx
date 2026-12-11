import { useState } from 'react';
import { useMonitoring } from '../core/MonitoringContext';
import { monitoringData } from '../core/monitoringData.js';
import EventTable from '../components/common/EventTable';
import EventFilter from '../components/common/EventFilter.jsx';
import EventDetailModal from '../components/common/EventDetailModal';
import { DEFAULT_EVENT_FILTERS, eventDetailRevision } from '../components/common/eventHistory.js';
import { isStale } from '../components/common/format.js';

export default function EventsPage() {
  const { state, isMock } = useMonitoring();
  const stale = isStale(state);
  const [selectedId, setSelectedId] = useState(null);
  const [filters, setFilters] = useState(DEFAULT_EVENT_FILTERS);
  const alerts = state.alerts;
  const selected = alerts.find(a => a.alertId === selectedId);
  const revision = eventDetailRevision(selected, state.detailRecoveryRevision);

  return (
    <section className="console-page" aria-labelledby="events-title">
      <header className="page-heading">
        <h1 id="events-title">Events</h1>
        <p className="page-description">화염 및 연기 경보 이력 조회</p>
      </header>
      <section className="panel">
        <h2>이벤트 이력</h2>
        <EventFilter filters={filters} onChange={setFilters} />
        <EventTable filters={filters} state={state} alerts={alerts} hasSnapshot={state.hasSnapshot}
          stale={stale} isMock={isMock} onSelect={setSelectedId} />
      </section>
      {selectedId && (
        <EventDetailModal alertId={selectedId} revision={revision} stale={stale} isMock={isMock}
          loadDetail={monitoringData.getAlertDetail} onClose={() => setSelectedId(null)} />
      )}
    </section>
  );
}
