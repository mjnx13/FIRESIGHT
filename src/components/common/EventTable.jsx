import { alertStatus, eventType, formatTime } from './format.js';

export default function EventTable({ alerts = [], hasSnapshot = false, onSelect }) {

  if (!alerts.length) return <div className="empty-state">{hasSnapshot ? '조회된 이벤트가 없습니다.' : '이벤트 데이터를 확인하지 못했습니다.'}</div>;
  
  return <div className="table-wrap"><table>
    <thead><tr><th scope="col">Alert ID</th><th scope="col">발생 시각 (KST)</th><th scope="col">유형</th><th scope="col">장치</th><th scope="col">상태</th>{onSelect && <th scope="col">상세</th>}</tr></thead>
    <tbody>{alerts.map(alert => <tr key={alert.alertId}>
      <td>{alert.alertId}</td><td>{formatTime(alert.triggeredAt)}</td><td>{eventType(alert)}</td><td>{alert.deviceId ?? 'N/A'}</td>
      <td><span className={alertStatus(alert) === 'WARN' ? 'red' : ''}>{alertStatus(alert)}</span></td>
      {onSelect && <td><button type="button" className="component-button" onClick={() => onSelect(alert.alertId)} aria-label={`${alert.alertId} 상세 보기`}>상세 보기</button></td>}
    </tr>)}</tbody>
  </table></div>;
}
