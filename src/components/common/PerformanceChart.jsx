import { useState } from 'react';
import { chartSegments } from '../../core/performanceHistory.js';
import { formatTime } from './format.js';
import { performanceMetrics } from './deviceStatus.js';

const W=640, H=200, LEFT=56, RIGHT=18, TOP=14, BOTTOM=30;
const metrics=performanceMetrics({});
export default function PerformanceChart({ history = [], stale = false, isMock = false }) {
  const [key,setKey]=useState('fps');
  const metric=metrics.find(m=>m.key===key);
  const segments=chartSegments(history,key);
  const points=segments.flat();
  const times=history.map(s=>s.timestamp);
  const first=times[0] ?? 0, last=times.at(-1) ?? first;
  const values=points.map(p=>p.value);
  const percent=['cpu','memory'].includes(key);
  const lo=percent ? 0 : Math.min(0,...values);
  const hi=percent ? 100 : Math.max(lo+1,...values);
  const x=t=>first===last ? (LEFT+W-RIGHT)/2 : LEFT+(t-first)/(last-first)*(W-LEFT-RIGHT);
  const y=v=>TOP+(hi-v)/(hi-lo)*(H-TOP-BOTTOM);
  const ticks=Array.from({length:5},(_,i)=>lo+(hi-lo)*i/4);
  return <section className="performance-chart">
    <div className="detail-heading"><h3>Performance Trend</h3><label className="chart-control">지표 <select value={key} onChange={e=>setKey(e.target.value)}>{metrics.map(m=><option key={m.key} value={m.key}>{m.label}</option>)}</select></label></div>
    <p className="component-note">{isMock ? 'SIMULATED · MOCK' : 'BACKEND · 수신 데이터'} · 최근 최대 60개 상태 신호 · {stale ? '최신성 미확인 / 과거 측정값' : '세션 내 수신 이력'}</p>
    {!points.length ? <div className="empty-state">{metric.label} 측정 이력이 없습니다. (N/A)</div> : <>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${metric.label} 시계열, 유효 측정 ${points.length}건`} className={`performance-svg ${stale?'historical':''}`}>
        <title>{`${metric.label} (${metric.unit.trim()})`}</title>
        {ticks.map(v=><g key={v}><line x1={LEFT} x2={W-RIGHT} y1={y(v)} y2={y(v)} className="chart-gridline"/><text x={LEFT-8} y={y(v)+4} textAnchor="end">{Number(v.toFixed(2))}</text></g>)}
        {segments.map((segment,i)=><g key={i}>{segment.length>1 && <polyline points={segment.map(p=>`${x(p.timestamp)},${y(p.value)}`).join(' ')} fill="none" stroke="currentColor" strokeWidth="2.5" />}{segment.map(p=><circle key={p.timestamp} cx={x(p.timestamp)} cy={y(p.value)} r="3.5" fill="currentColor"><title>{`${formatTime(new Date(p.timestamp).toISOString())}: ${p.value}${metric.unit}`}</title></circle>)}</g>)}
        <text x={LEFT} y={H-8}>{new Date(first).toLocaleTimeString('ko-KR',{timeZone:'Asia/Seoul',hourCycle:'h23'})}</text>
        {last!==first && <text x={W-RIGHT} y={H-8} textAnchor="end">{new Date(last).toLocaleTimeString('ko-KR',{timeZone:'Asia/Seoul',hourCycle:'h23'})}</text>}
      </svg>
      <p className="component-note">{points.length === 1 ? '측정값 1건 · 추세 확인에는 추가 상태 신호가 필요합니다.' : `유효 측정 ${points.length}건 / 전체 ${history.length}건 · 가로축 KST · 미수신 구간은 연결하지 않습니다.`}</p>
      <details className="chart-data"><summary>측정값 표 보기</summary><div className="table-wrap"><table><thead><tr><th scope="col">보고 시각</th><th scope="col">{metric.label}</th></tr></thead><tbody>{history.slice().reverse().map(s=><tr key={s.timestamp}><td>{formatTime(s.reportedAt)}</td><td>{Number.isFinite(s.values[key]) ? `${s.values[key]}${metric.unit}` : 'N/A'}</td></tr>)}</tbody></table></div></details>
    </>}
  </section>;
}
