import { useMonitoring } from '../core/MonitoringContext';
import AlertBanner from '../components/common/AlertBanner';
import DetectionPanel from '../components/common/DetectionPanel';
import { isStale } from '../components/common/format.js';

export default function MonitoringPage() {

  const { state, activeAlerts } = useMonitoring();
  const stale = isStale(state);
  
  return <section><h1>Monitoring</h1><p className="page-description">실시간 탐지 결과 및 활성 경보</p>
    <div className="panel"><h2>활성 경보</h2><AlertBanner alerts={activeAlerts} hasSnapshot={state.hasSnapshot} stale={stale} /></div>
    <DetectionPanel frames={Object.values(state.detections ?? {})} devices={state.devices} stale={stale} />
  </section>;
}
