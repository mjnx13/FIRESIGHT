import { confidenceText, formatTime } from './format.js';
import { detectionGroups, isFrameStale } from './alertDetectionView.js';
import TemporalChart from './TemporalChart.jsx';
import ConsoleIcon from './ConsoleIcon.jsx';

function DetectionCard({ group }) {
  return <section className={`detection-result-card ${group.tone}`}>
    <h3 className="signal-title"><ConsoleIcon name={group.tone} /><span>{group.code} · {group.label}</span></h3>
    <strong className={group.confidence === null ? 'detection-confidence missing' : 'detection-confidence'}>{confidenceText(group.confidence)}</strong>
    {group.confidence !== null && <progress aria-label={`${group.code} 최대 탐지 신뢰도`} max={1} value={group.confidence}/>}
    <p className="component-note">{!group.received ? '미수신' : group.count ? `탐지 ${group.count}개 · 최대 신뢰도` : '해당 프레임 탐지 없음'}</p>
  </section>;
}

export default function DetectionPanel({ frames = [], devices = [], stale = true, now = Date.now() }) {
  return <section className="panel"><h2>최근 AI 탐지 결과</h2>
    {stale && <div className="notice stale">최신 탐지 상태 미확인</div>}
    {!frames.length ? <><div className="detection-results">{detectionGroups(null).map(group=><DetectionCard key={group.code} group={group}/>)}</div><div className="empty-state">DETECTION 데이터 미수신 · 경보 상세에서 저장된 탐지 정보를 확인할 수 있습니다.</div><TemporalChart temporal={null} stale={stale}/></> : frames.map(frame=>{
      const device = devices.find(d=>d.deviceId===frame.deviceId);
      const frameStale = isFrameStale(frame,device,stale,now);
      return <article key={frame.deviceId} className="detection-frame">
        <strong>{frame.deviceId}</strong>
        <p className="component-note">{frame.source === 'MOCK' ? 'SIMULATED · Mock 예시' : 'Backend 수신 데이터'} · 탐지 {formatTime(frame.detectedAt)} · {frameStale ? '최신성 미확인' : '마지막 수신 프레임 (연속 수신 여부 미확인)'}</p>
        <div className="detection-results">{detectionGroups(frame).map(group=><DetectionCard key={group.code} group={group}/>)}</div>
        {frame.detections.length === 0 ? <p className="component-note">해당 프레임의 탐지 객체 없음 (경보 해제를 의미하지 않음)</p> : <div className="detection-objects"><h3>탐지 객체 상세</h3>{frame.detections.map((d,i)=><div className="data-row" key={`${d.detectionId ?? 'box'}-${i}`}><span>{d.className.toUpperCase()} · {confidenceText(d.confidence)}</span><strong>{d.bbox ? `[${d.bbox.join(', ')}]${frame.coordinateUnits === 'normalized' ? ' (0~1 비율)' : ' (단위 미확정)'}` : '좌표 미수신'}</strong></div>)}</div>}
        <TemporalChart temporal={frame.temporal} source={frame.source} stale={frameStale}/>
      </article>;
    })}
    <p className="component-note">탐지 신뢰도는 실제 화재 발생 확률이 아닙니다.</p>
  </section>;
}
