// D-44 / FE-11: local experiment-report model, NOT a confirmed Backend API schema.
// Rates are fractions in [0, 1]; alarm delay is seconds (not inference latency).
export const COMPARISON_METRICS = Object.freeze([
  Object.freeze({ key: 'fpr', label: '오경보율 (FPR)', unit: 'percent' }),
  Object.freeze({ key: 'fnr', label: '미탐률 (FNR)', unit: 'percent' }),
  Object.freeze({ key: 'alarmDelaySeconds', label: '경보 발생 지연', unit: 'seconds' }),
]);
export const DETECTOR_METRICS = Object.freeze([
  Object.freeze({ key: 'precision', label: 'Precision' }),
  Object.freeze({ key: 'recall', label: 'Recall' }),
  Object.freeze({ key: 'map', label: 'mAP' }),
]);
const record = (value, path) => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new TypeError(`${path}: expected object`);
  return value;
};
function metric(value, key, unit = 'percent') {
  if (value == null) return null;
  if (!Number.isFinite(value) || value < 0 || (unit === 'percent' && value > 1)) {
    throw new TypeError(`${key}: expected ${unit === 'percent' ? 'fraction in [0, 1]' : 'nonnegative finite seconds'}`);
  }
  return value;
}
function note(value, key, required = false) {
  if (value == null && !required) return null;
  if (typeof value !== 'string' || !value.trim()) throw new TypeError(`${key}: expected nonempty string`);
  return value.trim();
}
export function normalizeAiEvaluation(input) {
  const data = record(input, 'evaluation');
  if (!['MOCK', 'MEASURED'].includes(data.source)) throw new TypeError('evaluation.source: expected MOCK or MEASURED');
  const measured = data.source === 'MEASURED';
  const comparison = record(data.comparison ?? {}, 'comparison');
  const phase = (key) => {
    const values = record(comparison[key] ?? {}, `comparison.${key}`);
    return Object.fromEntries(COMPARISON_METRICS.map(m => [m.key, metric(values[m.key], `${key}.${m.key}`, m.unit)]));
  };
  const detector = record(data.detector ?? {}, 'detector');
  const metadata = record(data.metadata ?? {}, 'metadata');
  const result = {
    source: data.source,
    comparison: { before: phase('before'), after: phase('after') },
    detector: Object.fromEntries(DETECTOR_METRICS.map(m => [m.key, metric(detector[m.key], `detector.${m.key}`)])),
    metadata: {
      dataset: note(metadata.dataset, 'metadata.dataset', measured),
      modelVersion: note(metadata.modelVersion, 'metadata.modelVersion', measured),
      protocol: note(metadata.protocol, 'metadata.protocol', measured),
      mapDefinition: note(metadata.mapDefinition, 'metadata.mapDefinition'),
    },
  };
  if (measured && result.detector.map !== null && !result.metadata.mapDefinition) throw new TypeError('metadata.mapDefinition: required for measured mAP');
  return result;
}
// Select exactly one source. Missing real results must NEVER fall back to mock.
export function resolveAiEvaluation({ isMock = false, mock = null, measured = null } = {}) {
  const input = isMock ? mock : measured;
  if (input == null) return { kind: 'missing', report: null };
  try {
    const report = normalizeAiEvaluation(input);
    if (report.source !== (isMock ? 'MOCK' : 'MEASURED')) throw new TypeError('evaluation source mismatch');
    const values = [...Object.values(report.comparison.before), ...Object.values(report.comparison.after), ...Object.values(report.detector)];
    return { kind: values.some(v => v !== null) ? 'ready' : 'missing', report };
  } catch {
    return { kind: 'invalid', report: null };
  }
}
export function comparisonRows(report) {
  return COMPARISON_METRICS.map(m => {
    const before = report?.comparison.before[m.key] ?? null;
    const after = report?.comparison.after[m.key] ?? null;
    return { ...m, before, after, max: m.unit === 'percent' ? 1 : Math.max(1, before ?? 0, after ?? 0),
      delta: before === null || after === null ? null : (after - before) * (m.unit === 'percent' ? 100 : 1) };
  });
}
const number = v => new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 4 }).format(v);
export function formatAiMetric(value, unit = 'percent') {
  return value == null ? 'N/A' : `${number(unit === 'percent' ? value * 100 : value)}${unit === 'percent' ? '%' : '초'}`;
}
export function formatAiDelta(value, unit) {
  if (value == null) return 'N/A';
  const text = number(value);
  const signed = Number(text.replaceAll(',', '')) > 0 ? `+${text}` : text;
  return `${signed}${unit === 'percent' ? '%p' : '초'}`;
}
