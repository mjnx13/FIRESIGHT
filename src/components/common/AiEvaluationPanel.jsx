import { comparisonRows, DETECTOR_METRICS, formatAiMetric, formatAiDelta } from '../../models/aiEvaluation.js';
import '../../styles/aiEvaluation.css';

function ComparisonBar({ phase, value, metric }) {
  const label = phase === 'before' ? '적용 전' : '적용 후';
  return <div className="ai-eval-bar-row">
    <span>{label}</span>
    {value === null ? <span className="ai-eval-missing-track" aria-hidden="true" /> :
      <div className="ai-eval-track" aria-hidden="true"><span className={`ai-eval-fill ${phase}`} style={{ width: `${value / metric.max * 100}%` }} /></div>}
    <strong>{formatAiMetric(value, metric.unit)}</strong>
  </div>;
}
export default function AiEvaluationPanel({ evaluation }) {
  const { kind, report } = evaluation;
  const mock = report?.source === 'MOCK';
  const measured = report?.source === 'MEASURED' && kind === 'ready';
  const sourceLabel = mock ? 'SIMULATED · MOCK' : measured ? 'MEASURED · 실험 결과' : '미측정 · 실험 결과 미연동';
  return <section className="panel ai-evaluation" aria-labelledby="ai-eval-title">
    <div className="detail-heading ai-eval-heading"><h2 id="ai-eval-title">AI 성능 비교 분석 · FE-11</h2><span className={`ai-eval-source ${mock ? 'mock' : ''}`}>{sourceLabel}</span></div>
    <p className="component-note">Temporal Verification Performance · 시간적 검증 적용 전후 비교</p>
    {mock && <p className="notice ai-eval-notice">설계 예시용 가상 수치이며 실제 AI 성능 측정 결과가 아닙니다.</p>}
    {kind === 'invalid' && <p className="notice error" role="alert">평가 데이터 규격 또는 출처가 올바르지 않습니다. 수치를 표시하지 않습니다.</p>}
    {kind === 'missing' && <p className="notice">실험 결과가 제공되지 않았습니다. N/A는 미측정 또는 미제공을 의미합니다.</p>}
    {measured && <dl className="ai-eval-metadata"><div><dt>평가 데이터셋</dt><dd>{report.metadata.dataset}</dd></div><div><dt>모델 버전</dt><dd>{report.metadata.modelVersion}</dd></div><div><dt>평가 프로토콜</dt><dd>{report.metadata.protocol}</dd></div></dl>}
    <div className="ai-eval-legend"><span><i className="before" />시간적 검증 적용 전</span><span><i className="after" />적용 후</span></div>
    <div className="ai-eval-comparisons">{comparisonRows(report).map(metric => <div className="ai-eval-metric" key={metric.key}>
      <div className="ai-eval-metric-heading"><h3>{metric.label}</h3><span className="component-note">변화 (후 − 전): {formatAiDelta(metric.delta, metric.unit)}</span></div>
      <ComparisonBar phase="before" value={metric.before} metric={metric} />
      <ComparisonBar phase="after" value={metric.after} metric={metric} />
      <p className="component-note ai-eval-scale">공통 축: 0–{formatAiMetric(metric.max, metric.unit)}</p>
    </div>)}</div>
    <h3 className="ai-eval-detector-heading">AI 모델 평가 지표</h3>
    <div className="ai-eval-detector-grid">{DETECTOR_METRICS.map(metric => <div className="performance-card" key={metric.key}>
      <span>{metric.label}</span><strong>{formatAiMetric(report?.detector[metric.key])}</strong>
      <small>{report?.detector[metric.key] == null ? '미측정 / 미제공' : metric.key === 'map' ? report.metadata.mapDefinition ?? '평가 기준 미제공' : mock ? '가상 예시' : '실험 측정값'}</small>
    </div>)}</div>
    <p className="component-note">FPR = FP/(FP+TN), FNR = FN/(FN+TP). 비교 수치의 평가 단위와 지연 시간 집계 방식은 실험 프로토콜에 따릅니다. 경보 발생 지연은 장치의 단일 추론 지연과 별개입니다.</p>
  </section>;
}
