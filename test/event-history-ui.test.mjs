import test from 'node:test';
import assert from 'node:assert/strict';
import { compareEventAlerts, prepareEventHistory, eventTime, eventRowView, eventDetailRevision, loadSelectedDetail, detailErrorView } from '../src/components/common/eventHistory.js';
import { ApiClient } from '../src/core/ApiClient.js';
import { createMonitoringData } from '../src/core/monitoringData.js';
import { createInitialState, monitoringReducer, ACTION_TYPES, selectActiveAlerts } from '../src/core/monitoringReducer.js';
import { MockWebSocketClient } from '../src/core/MockWebSocketClient.js';
import { MonitoringService } from '../src/core/MonitoringService.js';
import { getMockScenario } from '../src/mocks/scenarios.js';

const at='2026-12-02T04:04:00Z';
const base={alertId:'a',deviceId:'d',detectionId:'det',eventType:'fire',status:'WARN',triggeredAt:at,clearedAt:null,acknowledgedAt:null};

test('D-22 KST formatting handles midnight, UTC offsets and invalid timestamps',()=>{
  assert.equal(eventTime('2026-12-02T15:00:00Z'), '2026. 12. 03. 00:00:00 (KST)');
  assert.equal(eventTime('2026-12-02T15:00:00+00:00'),eventTime('2026-12-02T15:00:00Z'));
  for(const invalid of [null,'bad','2026-02-30T00:00:00Z','2026-12-02T15:00:00','2026-12-02T15:00:00+09:00']) assert.equal(eventTime(invalid),'미확인');
});
test('D-22 sorting preserves microseconds, ties and invalid times without mutating input',()=>{
  const list=[{...base,alertId:'z',triggeredAt:'2026-12-02T04:04:00.123001Z'}, {...base,alertId:'b',triggeredAt:'2026-12-02T04:04:00.123009Z'}, {...base,alertId:'c',triggeredAt:'2026-12-02T04:04:00.1230090+00:00'}, {...base,alertId:'bad',triggeredAt:'bad'}];
  assert.deepEqual(prepareEventHistory(list).rows.map(a=>a.alertId),['b','c','z','bad']);
  assert.equal(list[0].alertId,'z'); assert.equal(compareEventAlerts(list[1],list[2]),-1);
});
test('D-22 duplicate IDs collapse, conflicting lifecycle is explicitly unknown',()=>{
  const clear={...base,status:'CLEARED',clearedAt:at};
  const equal=prepareEventHistory([base,{...base}]); assert.equal(equal.rows.length,1);assert.equal(equal.duplicateCount,1);assert.equal(equal.conflictCount,0);
  const conflict=prepareEventHistory([base,clear]); assert.equal(conflict.rows.length,1);assert.equal(conflict.conflictCount,1);assert.equal(eventRowView(conflict.rows[0]).lifecycle,'UNKNOWN'); assert.equal(conflict.rows[0].clearedAt,undefined);assert.equal(base.status,'WARN');
});
test('D-22 lifecycle, clearing and acknowledgement are independent',()=>{
  const ack=eventRowView({...base,eventType:'smoke',acknowledgedAt:at}); assert.equal(ack.type.code,'SMOKE');assert.equal(ack.lifecycle,'WARN');assert.equal(ack.ack,'acknowledged');assert.equal(ack.cleared,'해제 기록 없음');
  const clear=eventRowView({...base,status:'CLEARED',clearedAt:at});assert.equal(clear.lifecycle,'CLEARED');assert.equal(clear.ack,'unacknowledged');assert.equal(clear.cleared,eventTime(at));
  assert.equal(eventRowView({...base,status:'CLEARED'}).cleared,'미확인');assert.equal(eventRowView({...base,acknowledgedAt:'bad'}).ack,'unknown');
});
test('D-23 actual Mock detail GET and selected ID validation, including 404',async()=>{
  for(const scenario of ['normal','fire','smoke','offline']){
    const data=createMonitoringData(new ApiClient({useMock:true,mockScenario:scenario}));const [row]=await data.getAlerts();
    const detail=await loadSelectedDetail(data.getAlertDetail,row.alertId); assert.equal(detail.alertId,row.alertId);assert.equal(detail.status,row.status);assert.equal(detail.acknowledgedAt,row.acknowledgedAt);assert.equal(detail.detection.detectionId,row.detectionId);
    await assert.rejects(()=>loadSelectedDetail(data.getAlertDetail,'missing'),e=>e.status===404);
  }
  await assert.rejects(()=>loadSelectedDetail(async()=>({...base,alertId:'b'}),'a'),e=>e.code==='DETAIL_ID_MISMATCH');
});
test('D-23 non-Mock transport uses GET, encoded alert ID and mapped response',async t=>{
  const raw=getMockScenario('fire').alerts[0];raw.alert_id='test/id ?';
  const mock=t.mock.method(globalThis,'fetch',async (url,options)=>{assert.equal(url,'http://backend.test/api/v1/alerts/test%2Fid%20%3F');assert.equal(options.method,'GET');return Response.json(raw);});
  const data=createMonitoringData(new ApiClient({baseUrl:'http://backend.test/api/v1',useMock:false}));
  assert.equal((await loadSelectedDetail(data.getAlertDetail,raw.alert_id)).alertId,raw.alert_id);assert.equal(mock.mock.callCount(),1);
});
test('D-23 distinguishes HTTP, timeout, network and schema failures; unsafe old data not retained',()=>{
  for(const [error,pattern,retain] of [[{status:404},/404/,false],[{status:403},/403/,false],[{code:'TIMEOUT'},/시간 초과/,true],[{code:'NETWORK_ERROR'},/연결 실패/,true],[{code:'INVALID_DATA'},/데이터 오류/,false],[{code:'DETAIL_ID_MISMATCH'},/데이터 오류/,false],[{status:503},/503/,true]]){
    const view=detailErrorView(error);assert.match(view.title,pattern);assert.equal(view.retain,retain);
  }
});
test('D-23 revision changes for alert lifecycle and actual reconnect, not normal HEALTH sync',()=>{
  let state=createInitialState();const status=(s,isStale)=>state=monitoringReducer(state,{type:ACTION_TYPES.SET_CONNECTION_STATUS,payload:{status:s,isStale}});
  status('CONNECTING',true);status('SYNCING',true);status('CONNECTED',false);
  const rev=eventDetailRevision(base,state.detailRecoveryRevision);status('SYNCING',true);status('CONNECTED',false);assert.equal(eventDetailRevision(base,state.detailRecoveryRevision),rev);
  status('DISCONNECTED',true);status('SYNCING',true);assert.equal(eventDetailRevision(base,state.detailRecoveryRevision),rev);status('CONNECTED',false);assert.notEqual(eventDetailRevision(base,state.detailRecoveryRevision),rev);
  assert.notEqual(eventDetailRevision({...base,status:'CLEARED',clearedAt:at},state.detailRecoveryRevision),eventDetailRevision(base,state.detailRecoveryRevision));
});
test('D-22/23 service updates same Alert ID on ACK/CLEARED and preserves rows on connection loss',async()=>{
  let rows=[base],state=createInitialState();const ws=new MockWebSocketClient('empty');
  const service=new MonitoringService({getOverview:async()=>({devices:[],alerts:rows})},ws,a=>{state=monitoringReducer(state,a);});
  await service.initialize(); const rev=state.detailRecoveryRevision;
  rows=[{...base,acknowledgedAt:at}];ws.emit({type:'ACKNOWLEDGED',data:{alert_id:'a'}});await service.running;assert.equal(selectActiveAlerts(state).length,1);assert.equal(eventRowView(state.alerts[0]).ack,'acknowledged');assert.equal(state.detailRecoveryRevision,rev);
  ws.emit({type:'CONNECTION_LOST'});assert.equal(prepareEventHistory(state.alerts).rows.length,1);assert.equal(selectActiveAlerts(state).length,1);
  rows=[{...rows[0],status:'CLEARED',clearedAt:at}];ws.emit({type:'CONNECTION_RESTORED'});await service.running;assert.equal(selectActiveAlerts(state).length,0);assert.equal(prepareEventHistory(state.alerts).rows.length,1);assert.equal(eventRowView(state.alerts[0]).lifecycle,'CLEARED');assert.equal(state.detailRecoveryRevision,rev+1);service.dispose();
});
