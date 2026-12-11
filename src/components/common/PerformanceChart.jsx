import { useEffect, useRef, useState } from 'react';
import { chartSegments } from '../../core/performanceHistory.js';
import { formatTime } from './format.js';
import { performanceMetrics } from './deviceStatus.js';

const METRICS = performanceMetrics({});
const HEIGHT = 204;
const LEFT = 48, RIGHT = 12, TOP = 16, BOTTOM = 32;
const axisTime = timestamp => new Date(timestamp).toLocaleTimeString('ko-KR', {
  timeZone: 'Asia/Seoul', hourCycle: 'h23',
});

export default function PerformanceChart({ history = [], stale = false, isMock = false }) {
  const [key, setKey] = useState('fps');
  const [width, setWidth] = useState(640);
  const chart = useRef(null);

  // Use one SVG unit per CSS pixel so axis labels and dots keep their size.
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      if (entry.contentRect.width > 0) setWidth(entry.contentRect.width);
    });
    observer.observe(chart.current);
    return () => observer.disconnect();
  }, []);

  const metric = METRICS.find(m => m.key === key);
  const segments = chartSegments(history, key);
  const points = segments.flat();
  const first = history[0]?.timestamp ?? 0;
  const last = history.at(-1)?.timestamp ?? first;
  const values = points.map(p => p.value);
  const percent = ['cpu', 'memory'].includes(key);
  const lo = percent ? 0 : Math.min(0, ...values);
  const hi = percent ? 100 : Math.max(lo + 1, ...values);
  const plotWidth = Math.max(1, width - LEFT - RIGHT);
  const x = time => LEFT + (first === last ? 0.5 : (time - first) / (last - first)) * plotWidth;
  const y = value => TOP + (hi - value) / (hi - lo) * (HEIGHT - TOP - BOTTOM);
  const ticks = Array.from({ length: 5 }, (_, i) => lo + (hi - lo) * i / 4);

  return (
    <section className="performance-chart" ref={chart}>
      <div className="detail-heading">
        <h3>Performance Trend</h3>
        <label className="chart-control">지표
          <select value={key} onChange={e => setKey(e.target.value)}>
            {METRICS.map(m => <option key={m.key} value={m.key}>{m.label}</option>)}
          </select>
        </label>
      </div>
      <p className="component-note">{isMock ? 'SIMULATED · MOCK' : 'BACKEND · 수신 데이터'} · 최근 최대 60개 상태 신호 · {stale ? '최신성 미확인 / 과거 측정값' : '세션 내 수신 이력'}</p>
      {!points.length ? <div className="empty-state">{metric.label} 측정 이력이 없습니다. (N/A)</div> : (
        <>
          <svg width="100%" height={HEIGHT} viewBox={`0 0 ${width} ${HEIGHT}`} role="img"
            aria-label={`${metric.label} 시계열, 유효 측정 ${points.length}건`}
            className={`performance-svg ${stale ? 'historical' : ''}`}>
            <title>{`${metric.label} (${metric.unit.trim()})`}</title>
            {ticks.map(value => (
              <g key={value}>
                <line x1={LEFT} x2={width - RIGHT} y1={y(value)} y2={y(value)} className="chart-gridline" />
                <text x={LEFT - 8} y={y(value) + 4} textAnchor="end">{Number(value.toFixed(2))}</text>
              </g>
            ))}
            {segments.map((segment, i) => (
              <g key={i}>
                {segment.length > 1 && (
                  <polyline points={segment.map(p => `${x(p.timestamp)},${y(p.value)}`).join(' ')}
                    fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
                )}
                {segment.map(p => (
                  <circle key={p.timestamp} cx={x(p.timestamp)} cy={y(p.value)} r="3.5" fill="currentColor">
                    <title>{`${formatTime(new Date(p.timestamp).toISOString())}: ${p.value}${metric.unit}`}</title>
                  </circle>
                ))}
              </g>
            ))}
            <text x={first === last ? x(first) : LEFT} y={HEIGHT - 8} textAnchor={first === last ? 'middle' : 'start'}>{axisTime(first)}</text>
            {last !== first && <text x={width - RIGHT} y={HEIGHT - 8} textAnchor="end">{axisTime(last)}</text>}
          </svg>
          <p className="component-note">{points.length === 1 ? '측정값 1건 · 추세 확인에는 추가 상태 신호가 필요합니다.' : `유효 측정 ${points.length}건 / 전체 ${history.length}건 · 가로축 KST · 미수신 구간은 연결하지 않습니다.`}</p>
          <details className="chart-data">
            <summary>측정값 표 보기</summary>
            <div className="table-wrap"><table>
              <thead><tr><th scope="col">보고 시각</th><th scope="col">{metric.label}</th></tr></thead>
              <tbody>{history.slice().reverse().map(sample => (
                <tr key={sample.timestamp}>
                  <td>{formatTime(sample.reportedAt)}</td>
                  <td>{Number.isFinite(sample.values[key]) ? `${sample.values[key]}${metric.unit}` : 'N/A'}</td>
                </tr>
              ))}</tbody>
            </table></div>
          </details>
        </>
      )}
    </section>
  );
}
