import { formatTime } from './format.js';
import { formatElapsed, getDeviceView, parseLastSeen, performanceMetrics } from './deviceStatus.js';
import StatusBadge from './StatusBadge.jsx';
import PerformanceCard from './PerformanceCard.jsx';
import PerformanceChart from './PerformanceChart.jsx';

export default function DeviceCard({ device, stale = false, now, isMock = false, history = [], showChart = false }) {
  const view = getDeviceView(device, { stale, now });
  const rows = [['장치 연결',view.connection],['카메라',view.camera],['AI 모델 상태',view.ai]];
  return <article className="panel device-card">
    <div className="device-card-heading">
      <div><h2>{device.deviceName || device.deviceId}</h2><p className="component-note">{device.deviceId}</p></div>
      <span className="mode-badge">{isMock ? 'SIMULATED · MOCK' : 'BACKEND'}</span>
    </div>
    {view.lastReported && <p className="notice stale">현재 장치 상태 및 측정값의 최신성 미확인 · 마지막 보고값</p>}
    {rows.map(([label,status]) => <div className="data-row" key={label}><span>{label}</span><StatusBadge status={status} historical={view.lastReported && status.code!=='UNKNOWN'} /></div>)}
    <div className="data-row"><span>모델 버전</span><strong>{device.modelVersion ?? 'N/A'}</strong></div>
    <div className="data-row"><span>마지막 통신 (KST)</span><strong>{parseLastSeen(device.lastSeen) === null ? '미확인' : formatTime(device.lastSeen)}</strong></div>
    <div className="data-row"><span>통신 경과 시간</span><strong className={view.heartbeat.kind === 'delayed' ? 'yellow' : ''}>{formatElapsed(view.heartbeat.elapsedSeconds)}</strong></div>
    <div className="device-issues">
      {view.issues.map(issue => <div className={`device-issue ${issue.status.tone}`} key={issue.code}><StatusBadge status={issue.status} historical={view.lastReported && issue.tone==='error'} /><p>{issue.text}</p></div>)}
    </div>
    <p className="component-note">지연 경고 기준: {view.warnSeconds}초 (Frontend 표시용 설정, 장치 OFFLINE 판정과 별개)</p>
    <section className="device-performance" aria-label="성능 지표">
      <h3>System Performance</h3>
      <p className="component-note">{view.lastReported ? '최신성 미확인 · 마지막 수신 측정값' : '최근 장치 상태 신호에 포함된 측정값'}</p>
      <div className="device-performance-grid">{performanceMetrics(device).map(metric => <PerformanceCard key={metric.key} metric={metric} stale={view.lastReported} />)}</div>
      {showChart && <PerformanceChart history={history} stale={view.lastReported} isMock={isMock} />}
      <p className="component-note">추론 지연 시간 및 AI 실행 상태는 현재 Backend 규격에서 미제공입니다.</p>
    </section>
  </article>;
}
