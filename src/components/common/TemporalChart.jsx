export default function TemporalChart({ temporal, source, stale }) {
  return <section className="temporal-chart" aria-label="시간적 검증">
    <div className="alert-entry-heading"><h3>시간적 검증 · Temporal Verification</h3><small>{source === 'MOCK' ? 'SIMULATED · Mock 예시' : source === 'BACKEND' ? 'Edge 전달 데이터 · 후보 규격' : '데이터 미수신'}</small></div>
    {stale && <p className="component-note">마지막 수신 검증 결과 · 최신성 미확인</p>}
    {temporal?.kind !== 'ready' ? <div className="empty-state">{temporal?.kind === 'invalid' ? '시간적 검증 데이터 형식 오류 또는 미지원 규격' : '시간적 검증 데이터 미수신'}</div> : <>
      <div className="temporal-frames" role="list" aria-label="프레임별 탐지 여부">
        {temporal.frames.map((hit,i)=><span role="listitem" className={hit ? 'hit' : 'miss'} key={i} aria-label={`${i+1}번 프레임 ${hit ? '탐지' : '미탐지'}`} title={`${i+1}번 프레임`}>{hit}</span>)}
      </div>
      <p className="component-note">1 = 탐지 · 0 = 미탐지</p>
      <div className="data-row"><span>탐지 프레임 / 전체 프레임</span><strong>{temporal.hits} / {temporal.total}</strong></div>
      <div className="data-row"><span>탐지 비율</span><strong>{(temporal.ratio*100).toFixed(1)}%</strong></div>
      <div className="data-row"><span>Edge 판정 결과</span><strong>{temporal.result ?? '미수신'}</strong></div>
      <p className="component-note">프레임 관측값만 집계하며 경보 판정은 Edge 전달 결과를 표시합니다.</p>
    </>}
  </section>;
}
