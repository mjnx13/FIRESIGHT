import { useId } from 'react';
import { DEFAULT_EVENT_FILTERS, validateEventFilters } from './eventHistory.js';

export default function EventFilter({ filters, onChange }) {
  const errorId = useId();
  const error = validateEventFilters(filters);
  const set = (key, value) => onChange({ ...filters, [key]: value });

  return <fieldset className="event-filter">
    <legend>이벤트 검색</legend>
    <p className="component-note">경보 발생 날짜(KST) 및 상태 기준 · 현재 수신된 이력 내 검색</p>
    <div className="event-filter-grid">
      <label>시작 날짜
        <input type="date" value={filters.startDate} onChange={e => set('startDate', e.target.value)}
          aria-invalid={Boolean(error)} aria-describedby={error ? errorId : undefined} />
      </label>
      <label>종료 날짜
        <input type="date" value={filters.endDate} onChange={e => set('endDate', e.target.value)}
          aria-invalid={Boolean(error)} aria-describedby={error ? errorId : undefined} />
      </label>
      <label>탐지 유형
        <select value={filters.type} onChange={e => set('type', e.target.value)}>
          <option value="ALL">전체 유형</option><option value="FIRE">FIRE · 화염</option><option value="SMOKE">SMOKE · 연기</option>
        </select>
      </label>
      <label>경보 상태
        <select value={filters.status} onChange={e => set('status', e.target.value)}>
          <option value="ALL">전체 상태</option><option value="WARN">WARN · 활성</option><option value="CLEARED">CLEARED · 해제</option>
        </select>
      </label>
      <button type="button" className="component-button event-filter-reset" onClick={() => onChange({ ...DEFAULT_EVENT_FILTERS })}>초기화</button>
    </div>
    {error && <p id={errorId} className="event-filter-error" role="alert">{error}</p>}
  </fieldset>;
}
