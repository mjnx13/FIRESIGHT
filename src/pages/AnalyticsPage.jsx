import { useMonitoring } from '../core/MonitoringContext';
import { isStale } from '../components/common/format.js';
import { getDeviceView, performanceMetrics } from '../components/common/deviceStatus.js';
import PerformanceCard from '../components/common/PerformanceCard.jsx';
import PerformanceChart from '../components/common/PerformanceChart.jsx';
import useMonitoringClock from '../hooks/useMonitoringClock.js';
import DataState from '../components/common/DataState.jsx';

export default function AnalyticsPage() {
  const { state, isMock } = useMonitoring();
  const now = useMonitoringClock();
  return <section><h1>Analytics</h1><p className="page-description">기본 성능 지표 · FE-10</p>
    <p className="notice">FE-11(P1) 오경보율·미탐률·경보 지연 비교 분석은 실험 데이터 연동 후 구현 예정입니다.</p>
    {!state.devices.length ? <DataState state={state} emptyText="조회된 장치가 없습니다." unknownText="성능 데이터를 확인하지 못했습니다." /> : state.devices.map(device=>{
      const stale=getDeviceView(device,{stale:isStale(state),now}).lastReported;
      return <article className="panel device-card" key={device.deviceId}><h2>{device.deviceName || device.deviceId}</h2><p className="component-note">{isMock?'SIMULATED · MOCK':'BACKEND'} · {stale?'마지막 보고값 · 최신성 미확인':'최근 보고값'}</p><div className="device-performance-grid">{performanceMetrics(device).map(metric=><PerformanceCard key={metric.key} metric={metric} stale={stale}/>)}</div><PerformanceChart history={state.performanceHistory?.[device.deviceId] ?? []} stale={stale} isMock={isMock}/><p className="component-note">추론 지연 시간은 현재 Backend 규격에서 미제공입니다.</p></article>;
    })}
  </section>;
}
