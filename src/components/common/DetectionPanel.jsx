import { confidenceText, formatTime } from './format.js';

export default function DetectionPanel({ frames = [], devices = [], stale = true }) {
    
  return <section className="panel"><h2>최근 AI 탐지 결과</h2>
    {stale && <div className="notice stale">최신 탐지 상태 미확인</div>}
    {!frames.length ? <div className="empty-state">수신된 DETECTION 데이터가 없습니다. 경보 상세에서 저장된 탐지 정보를 확인할 수 있습니다.</div> : frames.map(frame => {
      const device = devices.find(d => d.deviceId === frame.deviceId);
      const frameStale = stale || device?.status !== 'ONLINE' || device?.cameraStatus === 'ERROR';
      return <article key={frame.deviceId} className="detection-frame">
      <strong>{frame.deviceId}</strong><p className="component-note">{frame.source === 'MOCK' ? 'SIMULATED · Mock 예시' : 'Backend 수신 데이터'} · {formatTime(frame.detectedAt)} · {frameStale ? '최신성 미확인' : '최근 수신 프레임'}</p>
      {!Array.isArray(frame.detections) || frame.detections.length === 0 ? <p>해당 프레임의 탐지 객체 없음 (경보 해제를 의미하지 않음)</p> : frame.detections.map((d, i) => <div className="data-row" key={`${d.detectionId ?? 'box'}-${i}`}><span>{d.className.toUpperCase()} · {confidenceText(d.confidence)}</span><strong>{d.bbox ? `[${d.bbox.join(', ')}]${frame.coordinateUnits === 'normalized' ? ' (비율)' : ' (단위 미확정)'}` : '좌표 미수신'}</strong></div>)}
      <p className="component-note">시간적 검증: {frame.temporal == null ? '미수신' : '원본 데이터 수신 · 표시 규격 확인 필요'}</p>
    </article>; })}
  </section>;
}
