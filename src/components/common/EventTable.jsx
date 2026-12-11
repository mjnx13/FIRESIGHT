import { eventRowView, prepareEventHistory, filterEventHistory } from './eventHistory.js';
import { useMemo } from 'react';
import DataState from './DataState.jsx';

const headings = {
  id: 'Alert ID', triggered: '발생 시각 (KST)', type: '유형', device: '장치',
  lifecycle: '경보 상태', cleared: '해제 시각 (KST)', ack: '관리자 확인', detail: '상세',
};

// The same field names label each record when its table is too narrow for eight columns.
function EventCell({ field, children }) {
  return (
    <td role="cell" className={`event-cell event-${field}`}>
      <span className="event-field-label" aria-hidden="true">{headings[field]}</span>
      <div className="event-field-value">{children}</div>
    </td>
  );
}

export default function EventTable({ alerts = [], hasSnapshot = false, stale = false, isMock = false, limit, onSelect, state, filters }) {
  const history = useMemo(() => prepareEventHistory(alerts), [alerts]);
  const result = useMemo(() => filters === undefined ? null : filterEventHistory(history, filters), [history, filters]);
  const matched = result?.rows ?? history.rows;
  const rows = limit === undefined ? matched : matched.slice(0, limit);
  if (!hasSnapshot && !history.rows.length) return state ? <DataState state={state} emptyText="조회된 이벤트가 없습니다." unknownText="이벤트 데이터 미확인" /> : <div className="empty-state">이벤트 데이터를 확인하지 못했습니다.</div>;
  return <div className="event-history">
    <div className="event-history-meta">
      <span>{isMock ? 'MOCK · 테스트 데이터' : 'BACKEND · 수신 데이터'} · 발생 시각 최신순 (KST)</span>
      <span role={result ? 'status' : undefined}>{result
        ? result.error ? `검색 결과 — / 전체 ${result.totalCount}건` : `검색 결과 ${matched.length}건 / 전체 ${result.totalCount}건`
        : <>{rows.length}건{limit !== undefined && ` / 전체 ${history.rows.length}건`}</>}</span>
    </div>
    {stale && <p className="component-note" role="status">마지막 수신 이력 · 최신 상태 미확인</p>}
    {history.duplicateCount > 0 && <p className="notice stale" role="status">중복 Alert ID {history.duplicateCount}건을 목록에서 통합했습니다.{history.conflictCount > 0 && ' 서로 다른 상태가 수신된 경보는 미확인으로 표시합니다.'}</p>}
    {result?.error ? <div className="empty-state" role="status">검색 조건을 수정해 주세요.</div> :
      !rows.length ? <div className="empty-state" role="status">{result?.active
        ? stale ? '마지막 수신 이력에서 검색 조건에 해당하는 이벤트가 없습니다. 최신 이력은 미확인입니다.' : '검색 조건에 해당하는 이벤트가 없습니다.'
        : stale ? '마지막 조회에서 기록이 없었습니다. 최신 이력은 미확인입니다.' : '조회된 이벤트가 없습니다.'}</div> :
      <div className="table-wrap">
        <table className="event-history-table" role="table">
          <thead role="rowgroup"><tr role="row">
            {Object.entries(headings).map(([field, label]) =>
              (field !== 'detail' || onSelect) && (
                <th key={field} role="columnheader" scope="col"
                  aria-sort={field === 'triggered' ? 'descending' : undefined}>{label}</th>
              )
            )}
          </tr></thead>
          <tbody role="rowgroup">{rows.map(alert => {
            const view = eventRowView(alert);
            return (
              <tr key={alert.alertId} role="row">
                <EventCell field="id">{alert.alertId}</EventCell>
                <EventCell field="triggered">{view.triggered}</EventCell>
                <EventCell field="type"><span className={`event-type-badge ${view.type.tone}`}>{view.type.code}</span></EventCell>
                <EventCell field="device">{alert.deviceId ?? 'N/A'}</EventCell>
                <EventCell field="lifecycle"><span className={`monitor-badge ${view.lifecycle.toLowerCase()}`}>{view.lifecycle}</span></EventCell>
                <EventCell field="cleared">{view.cleared}</EventCell>
                <EventCell field="ack"><span className={`monitor-badge ${view.ack === 'acknowledged' ? 'ack' : ''}`}>{view.acknowledged}</span></EventCell>
                {onSelect && (
                  <EventCell field="detail">
                    <button type="button" className="component-button" onClick={() => onSelect(alert.alertId)}
                      aria-label={`${alert.alertId} 상세 보기`}>상세 보기</button>
                  </EventCell>
                )}
              </tr>
            );
          })}</tbody>
        </table>
      </div>}
    <p className="component-note">경보 발생과 해제는 동일 Alert ID의 이력으로 표시합니다. 관리자 확인은 실제 경보 해제와 별개입니다.</p>
  </div>;
}
