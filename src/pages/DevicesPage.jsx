import { useMonitoring } from '../core/MonitoringContext';
import DeviceCard from '../components/common/DeviceCard';
import { isStale } from '../components/common/format.js';

export default function DevicesPage() {

  const { state } = useMonitoring();
  
  return <section><h1>Devices</h1><p className="page-description">JetRover 및 AI 시스템 상태</p>
    {state.devices.length ? state.devices.map(device => <DeviceCard key={device.deviceId} device={device} stale={isStale(state)} />) : <div className="empty-state">{state.hasSnapshot ? '조회된 장치가 없습니다.' : '장치 상태 미확인'}</div>}
  </section>;
}
