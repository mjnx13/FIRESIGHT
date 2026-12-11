import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { normalizeAiEvaluation, resolveAiEvaluation, comparisonRows, formatAiMetric, formatAiDelta } from '../src/models/aiEvaluation.js';
import { MOCK_AI_EVALUATION } from '../src/mocks/aiEvaluation.js';

const measured = (fields = {}) => ({ source:'MEASURED', metadata:{ dataset:'test-fixture', modelVersion:'test-model', protocol:'test-only protocol', mapDefinition:'mAP@0.50:0.95' }, ...fields });
const demo = () => resolveAiEvaluation({ isMock:true, mock:MOCK_AI_EVALUATION });

test('D-44 Mock has exactly the requested illustrative values and unmeasured detector scores', () => {
  const { kind, report } = demo();
  assert.equal(kind,'ready'); assert.equal(report.source,'MOCK');
  assert.deepEqual(report.comparison, { before:{fpr:.20,fnr:.08,alarmDelaySeconds:.4}, after:{fpr:.08,fnr:.07,alarmDelaySeconds:2.4} });
  assert.deepEqual(report.detector,{precision:null,recall:null,map:null});
});
test('D-44 real mode never falls back to Mock', () => {
  assert.deepEqual(resolveAiEvaluation({ isMock:false, mock:MOCK_AI_EVALUATION }),{kind:'missing',report:null});
  assert.deepEqual(resolveAiEvaluation({ isMock:false, measured:MOCK_AI_EVALUATION }),{kind:'invalid',report:null});
});
test('D-44 Mock mode never uses measured results as fallback', () => {
  assert.equal(resolveAiEvaluation({ isMock:true, measured:measured() }).kind,'missing');
  assert.equal(resolveAiEvaluation({ isMock:true, mock:measured() }).kind,'invalid');
});
test('D-44 measured report requires source and evaluation metadata', () => {
  for (const bad of [{}, {source:'BACKEND'}, {source:'MEASURED'}, measured({metadata:{dataset:'x',modelVersion:'m',protocol:' '}})]) assert.throws(()=>normalizeAiEvaluation(bad),TypeError);
});
test('D-44 mAP measured result requires metric definition', () => {
  const input = measured({ detector:{map:.42} });
  assert.equal(normalizeAiEvaluation(input).metadata.mapDefinition,'mAP@0.50:0.95');
  delete input.metadata.mapDefinition;
  assert.throws(()=>normalizeAiEvaluation(input), /mapDefinition/);
});
test('D-44 real zero is measured and distinct from missing', () => {
  const { kind, report } = resolveAiEvaluation({ measured:measured({comparison:{before:{fpr:0}},detector:{precision:0,recall:1}}) });
  assert.equal(kind,'ready'); assert.equal(report.comparison.before.fpr,0); assert.equal(report.comparison.before.fnr,null);
  assert.equal(formatAiMetric(0),'0%'); assert.equal(formatAiMetric(0,'seconds'),'0초'); assert.equal(formatAiMetric(null),'N/A');
  assert.equal(formatAiMetric(report.detector.recall),'100%');
});
test('D-44 invalid fractions and nonfinite delays are rejected, not clamped', () => {
  for(const v of [-.1,1.01,20,'0.2',NaN,Infinity]) {
    assert.throws(()=>normalizeAiEvaluation(measured({comparison:{before:{fpr:v}}})),TypeError);
    assert.throws(()=>normalizeAiEvaluation(measured({detector:{recall:v}})),TypeError);
  }
  for(const v of [-1,NaN,Infinity,'2.4']) assert.throws(()=>normalizeAiEvaluation(measured({comparison:{after:{alarmDelaySeconds:v}}})),TypeError);
});
test('D-44 missing and partially measured reports do not create fake values or deltas', () => {
  assert.equal(resolveAiEvaluation({measured:measured()}).kind,'missing');
  const { report } = resolveAiEvaluation({measured:measured({comparison:{before:{fnr:.1}}})});
  assert.equal(comparisonRows(report)[1].delta,null);
  assert.ok(comparisonRows(null).every(m=>m.before===null&&m.after===null&&m.delta===null));
});
test('D-44 comparison axes shared within each pair, deltas use percentage points and seconds', () => {
  const rows=comparisonRows(demo().report);
  assert.deepEqual(rows.map(m=>m.max),[1,1,2.4]);
  assert.deepEqual(rows.map(m=>formatAiDelta(m.delta,m.unit)),['-12%p','-1%p','+2초']);
  assert.equal(formatAiMetric(rows[2].before,'seconds'),'0.4초');
  const zero = comparisonRows(normalizeAiEvaluation(measured({comparison:{before:{alarmDelaySeconds:0},after:{alarmDelaySeconds:0}}})))[2];
  assert.equal(zero.max,1); assert.equal(zero.delta,0);
});
test('D-44 normalized report is independent of source fixture and invalid structure is rejected', () => {
  const a = demo().report; a.comparison.before.fpr=.3;
  assert.equal(demo().report.comparison.before.fpr,.2);
  for (const bad of [[], 'bad', {source:'MOCK', comparison:[]}, {source:'MOCK', detector:3}]) assert.throws(()=>normalizeAiEvaluation(bad),TypeError);
});
test('D-44 Analytics retains FE-10 and mounts FE-11 independently of devices', () => {
  const page=readFileSync(new URL('../src/pages/AnalyticsPage.jsx',import.meta.url),'utf8');
  assert.match(page,/<PerformanceChart\b/); assert.match(page,/<PerformanceCard\b/); assert.match(page,/<DataState\b/);
  assert.match(page,/resolveAiEvaluation\(\{ isMock, mock: MOCK_AI_EVALUATION, measured: null \}\)/);
  assert.match(page,/\}\s*<AiEvaluationPanel evaluation=\{evaluation\} \/>/);
});
