import { useEffect, useRef, useState } from 'react';
import { alertStatus, confidenceText, eventType, formatTime } from './format.js';

export default function EventDetailModal({ alertId, revision, stale, loadDetail, onClose }) {

  const ref = useRef(null);
  const [result, setResult] = useState({ id: null, revision: null, data: null, error: null });

  useEffect(() => {
    const dialog = ref.current;
    const previousFocus = document.activeElement;
    dialog.showModal();
    return () => { if (dialog.open) dialog.close(); previousFocus?.focus?.(); };
  }, []);
  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => loadDetail(alertId)).then(data => {
      if (!cancelled) setResult({ id: alertId, revision, data, error: null });
    }).catch(error => {
      if (!cancelled) setResult({ id: alertId, revision, data: null, error: error?.message ?? String(error) });
    });
    return () => { cancelled = true; };
  }, [alertId, revision, loadDetail]);

  const current = result.id === alertId && result.revision === revision;
  const detail = current ? result.data : null;
  const detection = detail?.detection;
  const rows = detail ? [
    ['Alert ID', detail.alertId], ['Detection ID', detail.detectionId ?? detection?.detectionId], ['장치', detail.deviceId], ['유형', eventType(detail)], ['상태', alertStatus(detail)],
    ['발생 시각', formatTime(detail.triggeredAt)], ['해제 시각', detail.clearedAt ? formatTime(detail.clearedAt) : '해제 기록 없음'], ['관리자 확인 시각', detail.acknowledgedAt ? formatTime(detail.acknowledgedAt) : '확인 기록 없음'],
    ['탐지 유형', detection?.className], ['탐지 신뢰도', confidenceText(detection?.confidence)], ['탐지 시각', formatTime(detection?.detectedAt)], ['Bounding Box (0~1 비율)', detection?.bbox?.join(', ')],
  ] : [];
  
  return <dialog ref={ref} className="event-detail-modal" aria-labelledby="event-detail-title" onCancel={event => { event.preventDefault(); onClose(); }}>
    <div className="detail-heading"><h2 id="event-detail-title">이벤트 상세</h2><button type="button" className="component-button" onClick={onClose} autoFocus>닫기</button></div>
    {stale && <div className="notice stale">실시간 연결 또는 목록 최신 상태 미확인</div>}
    {!current ? <div className="notice loading" role="status">상세 정보 조회 중</div> : result.error ? <div className="notice error" role="alert">{result.error}</div> : <>
      {rows.map(([label, value]) => <div className="data-row" key={label}><span>{label}</span><strong>{value ?? 'N/A'}</strong></div>)}
      {!detection && <p className="component-note">연결된 탐지 상세 정보가 없습니다.</p>}
      <p className="component-note">관리자 확인과 실제 경보 해제는 별개입니다. 시간적 검증 정보는 REST 상세 규격에 포함되지 않습니다.</p>
    </>}
  </dialog>;
}
