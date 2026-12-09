import { Outlet } from 'react-router-dom';
import Sidebar from './Sidebar';
import Header from './Header';
import { useMonitoring } from '../../core/MonitoringContext';
import { formatTime, isStale } from '../common/format.js';

export default function AppLayout() {
  const { state, refreshData, reconnectNow, isMock } = useMonitoring();
  const stale=isStale(state);
  const status=state.connectionState.status;
  const canReconnect=['DISCONNECTED','RECONNECTING','UNKNOWN'].includes(status);
  return <div className="app-shell"><Sidebar/><main className="main-layout"><Header/>
    <div className="page-content">
      <section className="recovery-panel" aria-label="관제 데이터 복구">
        <div><strong>데이터 갱신 및 연결 복구</strong><p className="component-note">마지막 REST 갱신: {formatTime(state.lastSnapshotAt)}</p></div>
        <div className="recovery-actions">
          <button type="button" className="component-button" disabled={state.isLoading} onClick={()=>void refreshData()}>{state.isLoading?'조회 중…':state.error?'재시도 (REST)':'수동 재조회 (REST)'}</button>
          <button type="button" className="component-button" disabled={!canReconnect} onClick={()=>reconnectNow()}>{isMock?'Mock 재연결':'WebSocket 재연결'}</button>
        </div>
        {status==='RECONNECTING' && <p className="component-note">자동 재연결 진행 중 · 대기 중이면 즉시 재시도합니다. 이미 연결을 시도 중이면 중복 연결하지 않습니다.</p>}
      </section>
      {state.isLoading && <div className="notice loading" role="status">{state.hasSnapshot?'관제 데이터를 갱신하는 중입니다. 기존 수신값을 유지합니다.':'관제 데이터를 불러오는 중입니다.'}</div>}
      {state.error && <div className="notice error" role="alert">데이터 조회 실패: {state.error}<p>{state.hasSnapshot?'마지막 수신 데이터 및 경보를 유지합니다.':'현재 경보 및 장치 상태를 확인할 수 없습니다.'} 상단의 REST 재시도를 이용하세요.</p></div>}
      {['DISCONNECTED','CONNECTING','RECONNECTING','SYNCING','UNKNOWN'].includes(status) && <div className={`notice ${status==='DISCONNECTED'?'error':'stale'}`} role="status">{{DISCONNECTED:'실시간 서버 연결 끊김 · 경보 상태 미확인',CONNECTING:'서버 연결 시도 중',RECONNECTING:'WebSocket 재연결 진행 중 · 기존 경보 유지',SYNCING:'REST 데이터 동기화 중 또는 실패 · 최신 상태 미확인',UNKNOWN:'서버 연결 미확인'}[status]}</div>}
      {state.hasSnapshot && stale && <div className="notice stale" role="status">최신성 미확인 · 마지막 수신 데이터를 표시합니다. 마지막 REST 갱신: {formatTime(state.lastSnapshotAt)}</div>}
      {!state.hasSnapshot && !state.isLoading && !state.error && <div className="notice" role="status">현재 관제 상태를 확인할 수 없습니다.</div>}
      <Outlet/>
    </div><footer className="main-footer">FIRESIGHT · 연구·교육용 관제 보조 시스템</footer>
  </main></div>;
}
