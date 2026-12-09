import { eventRowView, prepareEventHistory } from './eventHistory.js';
import { useMemo } from 'react';
import DataState from './DataState.jsx';

export default function EventTable({ alerts = [], hasSnapshot = false, stale = false, isMock = false, limit, onSelect, state }) {
  const history = useMemo(() => prepareEventHistory(alerts), [alerts]);
  const rows = limit === undefined ? history.rows : history.rows.slice(0, limit);
  if (!hasSnapshot && !rows.length) return state ? <DataState state={state} emptyText="조회된 이벤트가 없습니다." unknownText="이벤트 데이터 미확인" /> : <div className="empty-state">이벤트 데이터를 확인하지 못했습니다.</div>;
  return <div className="event-history">
    <div className="event-history-meta">
      <span>{isMock ? 'MOCK · 테스트 데이터' : 'BACKEND · 수신 데이터'} · 발생 시각 최신순 (KST)</span>
      <span>{rows.length}건{limit !== undefined && ` / 전체 ${history.rows.length}건`}</span>
    </div>
    {stale && <p className="component-note" role="status">마지막 수신 이력 · 최신 상태 미확인</p>}
    {history.duplicateCount > 0 && <p className="notice stale" role="status">중복 Alert ID {history.duplicateCount}건을 목록에서 통합했습니다.{history.conflictCount > 0 && ' 서로 다른 상태가 수신된 경보는 미확인으로 표시합니다.'}</p>}
    {!rows.length ? <div className="empty-state">{stale ? '마지막 조회에서 기록이 없었습니다. 최신 이력은 미확인입니다.' : '조회된 이벤트가 없습니다.'}</div> :
      <div className="table-wrap"><table className="event-history-table">
        <thead><tr><th scope="col">Alert ID</th><th scope="col" aria-sort="descending">발생 시각 (KST)</th><th scope="col">유형</th><th scope="col">장치</th><th scope="col">경보 상태</th><th scope="col">해제 시각 (KST)</th><th scope="col">관리자 확인</th>{onSelect && <th scope="col">상세</th>}</tr></thead>
        <tbody>{rows.map(alert => {
          const view = eventRowView(alert);
          return <tr key={alert.alertId}>
            <td className="event-id">{alert.alertId}</td><td>{view.triggered}</td>
            <td><span className={`event-type-badge ${view.type.tone}`}>{view.type.code}</span></td>
            <td>{alert.deviceId ?? 'N/A'}</td>
            <td><span className={`monitor-badge ${view.lifecycle.toLowerCase()}`}>{view.lifecycle}</span></td>
            <td>{view.cleared}</td>
            <td><span className={`monitor-badge ${view.ack === 'acknowledged' ? 'ack' : ''}`}>{view.acknowledged}</span></td>
            {onSelect && <td><button type="button" className="component-button" onClick={() => onSelect(alert.alertId)} aria-label={`${alert.alertId} 상세 보기`}>상세 보기</button></td>}
          </tr>;
        })}</tbody>
      </table></div>}
    <p className="component-note">경보 발생과 해제는 동일 Alert ID의 이력으로 표시합니다. 관리자 확인은 실제 경보 해제와 별개입니다.</p>
  </div>;
}
