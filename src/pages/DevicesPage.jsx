import { useMonitoring } from '../core/MonitoringContext';
import DeviceCard from '../components/common/DeviceCard';
import { isStale } from '../components/common/format.js';
import useMonitoringClock from '../hooks/useMonitoringClock.js';

export default function DevicesPage() {
  const { state, isMock } = useMonitoring();
  const now = useMonitoringClock();
  return <section><h1>Devices</h1><p className="page-description">JetRover 및 AI 시스템 상태 · 최근 성능 측정값</p>
    {state.devices.length ? state.devices.map(device => <DeviceCard key={device.deviceId} device={device} stale={isStale(state)} now={now} isMock={isMock} />) : <div className="empty-state">{state.hasSnapshot && !isStale(state) ? '조회된 장치가 없습니다.' : '장치 상태 미확인'}</div>}
  </section>;
}
