import { formatTime, measurement } from './format.js';

export default function DeviceCard({ device, stale = false }) {
    
  const rows = [
    ['장치 연결', device.status ?? 'UNKNOWN'], ['카메라', device.cameraStatus ?? 'UNKNOWN'],
    ['AI 모델 상태', device.aiStatus ?? 'UNKNOWN'], ['모델 버전', device.modelVersion ?? 'N/A'],
    ['마지막 통신', formatTime(device.lastSeen)], ['추론 FPS', measurement(device.inferenceFps, ' FPS')],
    ['CPU', measurement(device.cpuUsage, '%')], ['메모리', measurement(device.memoryUsage, '%')], ['온도', measurement(device.temperature, '°C')],
  ];
  return <article className="panel device-card">
    <h2>{device.deviceName ?? device.deviceId}</h2><p className="component-note">{device.deviceId}</p>
    {(stale || device.status !== 'ONLINE') && <p className="notice stale">마지막 보고값 · 현재 장치 상태 또는 측정값 미확인</p>}
    {rows.map(([label, value]) => <div className="data-row" key={label}><span>{label}</span><strong className={value === 'ERROR' || value === 'OFFLINE' ? 'red' : ''}>{value}</strong></div>)}
  </article>;
}
