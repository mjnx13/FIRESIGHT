import { useMonitoring } from '../core/MonitoringContext';
import DataState from '../components/common/DataState.jsx';
import DeviceCard from '../components/common/DeviceCard';
import { isStale } from '../components/common/format.js';
import useMonitoringClock from '../hooks/useMonitoringClock.js';

export default function DevicesPage() {
  const { state, isMock } = useMonitoring();
  const now = useMonitoringClock();

  return (
    <section className="console-page" aria-labelledby="devices-title">
      <header className="page-heading">
        <h1 id="devices-title">Devices</h1>
        <p className="page-description">JetRover 및 AI 시스템 상태 · 최근 성능 측정값</p>
      </header>
      {state.devices.length ? state.devices.map(device => (
        <DeviceCard key={device.deviceId} device={device} stale={isStale(state)} now={now}
          isMock={isMock} history={state.performanceHistory?.[device.deviceId] ?? []} showChart />
      )) : (
        <DataState state={state} emptyText="조회된 장치가 없습니다." unknownText="장치 상태 미확인" />
      )}
    </section>
  );
}
