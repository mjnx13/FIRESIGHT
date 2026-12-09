import { measurement } from './format.js';
export default function PerformanceCard({ metric, stale }) {
  const ratio = ['cpu','memory'].includes(metric.key);
  return <div className="performance-card">
    <span>{metric.label}</span>
    <strong className={stale ? 'gray' : ''}>{measurement(metric.value, metric.unit)}</strong>
    {ratio && metric.value !== null && <progress className={stale ? 'historical' : ''} max={100} value={metric.value} aria-label={metric.label} />}
    <small>{metric.value === null ? '미측정 / 미제공' : stale ? '마지막 보고값' : '최근 보고값'}</small>
  </div>;
}
