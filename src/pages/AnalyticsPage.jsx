import { useMonitoring } from '../core/MonitoringContext';
import { isStale } from '../components/common/format.js';
import { getDeviceView, performanceMetrics } from '../components/common/deviceStatus.js';
import PerformanceCard from '../components/common/PerformanceCard.jsx';
import PerformanceChart from '../components/common/PerformanceChart.jsx';
import useMonitoringClock from '../hooks/useMonitoringClock.js';
import DataState from '../components/common/DataState.jsx';
import AiEvaluationPanel from '../components/common/AiEvaluationPanel.jsx';
import { resolveAiEvaluation } from '../models/aiEvaluation.js';
import { MOCK_AI_EVALUATION } from '../mocks/aiEvaluation.js';

export default function AnalyticsPage() {
  const { state, isMock } = useMonitoring();
  const now = useMonitoringClock();
  // No verified experiment report or confirmed API yet. Do not substitute live device data.
  const evaluation = resolveAiEvaluation({ isMock, mock: MOCK_AI_EVALUATION, measured: null });

  return (
    <section className="console-page" aria-labelledby="analytics-title">
      <header className="page-heading">
        <h1 id="analytics-title">Analytics</h1>
        <p className="page-description">장치 성능 지표 · FE-10 / AI 성능 비교 분석 · FE-11</p>
      </header>
      {!state.devices.length ? (
        <DataState state={state} emptyText="조회된 장치가 없습니다." unknownText="성능 데이터를 확인하지 못했습니다." />
      ) : state.devices.map(device => {
        const stale = getDeviceView(device, { stale: isStale(state), now }).lastReported;
        return (
          <article className="panel analytics-device" key={device.deviceId}>
            <h2>{device.deviceName || device.deviceId}</h2>
            <p className="component-note">{isMock ? 'SIMULATED · MOCK' : 'BACKEND'} · {stale ? '마지막 보고값 · 최신성 미확인' : '최근 보고값'}</p>
            <div className="device-performance-grid">
              {performanceMetrics(device).map(metric => (
                <PerformanceCard key={metric.key} metric={metric} stale={stale} />
              ))}
            </div>
            <PerformanceChart history={state.performanceHistory?.[device.deviceId] ?? []} stale={stale} isMock={isMock} />
            <p className="component-note">추론 지연 시간은 현재 Backend 규격에서 미제공입니다.</p>
          </article>
        );
      })}
      <AiEvaluationPanel evaluation={evaluation} />
    </section>
  );
}
