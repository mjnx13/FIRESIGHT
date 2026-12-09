import { useEffect, useRef, useState } from 'react';
import { confidenceText, formatTime } from './format.js';
import { detailErrorView, eventRowView, eventTime, loadSelectedDetail } from './eventHistory.js';

export default function EventDetailModal({ alertId, revision, stale, isMock = false, loadDetail, onClose }) {
  const ref = useRef(null);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState(null);
  const requestKey = JSON.stringify([alertId, revision, attempt]);

  useEffect(() => {
    const dialog = ref.current;
    const previousFocus = document.activeElement;
    dialog.showModal();
    return () => { if (dialog.open) dialog.close(); if (previousFocus?.isConnected) previousFocus.focus?.(); };
  }, []);
  useEffect(() => {
    let cancelled = false;
    // Deferring start also avoids a redundant StrictMode setup request.
    Promise.resolve().then(async () => {
      if (cancelled) return;
      try {
        const data = await loadSelectedDetail(loadDetail, alertId);
        if (!cancelled) setResult({ key: requestKey, id: alertId, data, receivedAt: new Date().toISOString(), error: null });
      } catch (error) {
        if (cancelled) return;
        const info = detailErrorView(error);
        setResult(previous => {
          const retain = info.retain && previous?.id === alertId;
          return { key: requestKey, id: alertId, error: info, data: retain ? previous.data : null, receivedAt: retain ? previous.receivedAt : null };
        });
      }
    });
    return () => { cancelled = true; };
  }, [alertId, requestKey, loadDetail]);

  const sameId = result?.id === alertId;
  const loading = !sameId || result.key !== requestKey;
  const error = !loading ? result.error : null;
  const detail = sameId ? result.data : null;
  const historical = Boolean(detail && (loading || error || stale));
  const view = detail ? eventRowView(detail) : null;
  const detection = detail?.detection;
  const retry = () => setAttempt(n => n + 1);
  const rows = detail ? [
    ['Alert ID', detail.alertId], ['Detection ID', detail.detectionId ?? detection?.detectionId], ['장치', detail.deviceId],
    ['발생 시각', view.triggered], ['해제 시각', view.cleared],
    ['관리자 확인 시각', detail.acknowledgedAt === null ? '확인 기록 없음' : eventTime(detail.acknowledgedAt)],
    ['탐지 유형', detection?.className?.toUpperCase()], ['탐지 신뢰도', confidenceText(detection?.confidence)],
    ['탐지 시각', eventTime(detection?.detectedAt)], ['Bounding Box (0~1 비율)', detection?.bbox?.join(', ')],
    ['시간적 검증 결과', 'REST 상세 API 규격 미포함'],
  ] : [];
  return <dialog ref={ref} className="event-detail-modal" aria-labelledby="event-detail-title" onCancel={event => { event.preventDefault(); onClose(); }}>
    <div className="detail-heading"><h2 id="event-detail-title">이벤트 상세</h2><button type="button" className="component-button" onClick={onClose} autoFocus>닫기</button></div>
    <p className="component-note">{isMock ? 'MOCK · 테스트 데이터' : 'BACKEND · 상세 API'} · {alertId}</p>
    {stale && <div className="notice stale" role="status">실시간 연결 또는 목록 최신 상태 미확인</div>}
    {loading && <div className="notice loading" role="status">상세 정보 {detail ? '갱신' : '조회'} 중</div>}
    {error && <div className="notice error" role="alert"><strong>{error.title}</strong><p>{error.message}</p><p className="component-note">{error.diagnostic}</p><button type="button" className="component-button retry-button" onClick={retry}>재시도 (Retry)</button></div>}
    {detail && <>
      <div className="event-detail-meta"><span className={`event-type-badge ${view.type.tone}`}>{view.type.code}</span><span className={`monitor-badge ${view.lifecycle.toLowerCase()}`}>{view.lifecycle}</span><span className={`monitor-badge ${view.ack === 'acknowledged' ? 'ack' : ''}`}>{view.ack === 'acknowledged' ? '관리자 확인 완료' : view.ack === 'unacknowledged' ? '관리자 미확인' : '확인 여부 미수신'}</span></div>
      <p className="component-note" role="status">{historical ? '마지막 수신 상세 · 최신 상태 미확인' : '상세 조회 성공'} · 조회 시각 {formatTime(result.receivedAt)}</p>
      {rows.map(([label, value]) => <div className="data-row" key={label}><span>{label}</span><strong>{value ?? 'N/A'}</strong></div>)}
      {!detection && <p className="component-note">연결된 탐지 상세 정보가 없습니다.</p>}
      <p className="component-note">관리자 확인과 실제 경보 해제는 별개입니다. 시간적 검증 정보는 REST 상세 규격에 포함되지 않습니다.</p>
      {!loading && !error && <button type="button" className="component-button retry-button" onClick={retry}>상세 새로고침</button>}
    </>}
  </dialog>;
}
