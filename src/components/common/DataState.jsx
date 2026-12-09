import { isStale } from './format.js';
export default function DataState({ state, emptyText, unknownText = '데이터 미확인' }) {
  const kind=state.error ? 'error' : state.isLoading ? 'loading' : isStale(state) ? 'unknown' : 'empty';
  const message={error:unknownText+' · 조회 실패',loading:'데이터를 불러오는 중입니다.',unknown:unknownText,empty:emptyText}[kind];
  return <div className={`empty-state data-state ${kind}`} role="status">{message}</div>;
}
