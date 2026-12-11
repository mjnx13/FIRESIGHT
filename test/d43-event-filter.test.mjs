import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_EVENT_FILTERS, eventKstDate, validateEventFilters, filterEventHistory, prepareEventHistory, eventDetailRevision } from '../src/components/common/eventHistory.js';
import { createInitialState, monitoringReducer, ACTION_TYPES, selectActiveAlerts } from '../src/core/monitoringReducer.js';
import { ApiClient } from '../src/core/ApiClient.js';
import { createMonitoringData } from '../src/core/monitoringData.js';

const make = (alertId, triggeredAt, eventType = 'fire', status = 'WARN') => ({alertId, deviceId:'d', detectionId:`det-${alertId}`, triggeredAt, eventType, status, clearedAt:status === 'CLEARED' ? '2026-12-10T16:00:00Z' : null, acknowledgedAt:null});
const rows = [make('a','2026-12-09T14:59:59.999999Z'), make('b','2026-12-09T15:00:00Z','smoke'), make('c','2026-12-10T14:59:59.999999Z','fire','CLEARED'), make('d','2026-12-10T15:00:00Z','smoke','CLEARED'), make('e','bad')];
const query = (filters, alerts=rows) => filterEventHistory(prepareEventHistory(alerts), filters);
const ids = result => result.rows.map(a=>a.alertId);

test('D-43 default filters retain all rows in latest-first order including unknown dates',()=>{
  assert.deepEqual(ids(query(DEFAULT_EVENT_FILTERS)), ['d','c','b','a','e']);
  assert.equal(query().totalCount,5); assert.equal(query().active,false);
});
test('D-43 KST midnight and inclusive same-day range preserve microseconds',()=>{
  assert.equal(eventKstDate(rows[0].triggeredAt),'2026-12-09');
  assert.equal(eventKstDate(rows[1].triggeredAt),'2026-12-10');
  assert.deepEqual(ids(query({startDate:'2026-12-10',endDate:'2026-12-10'})),['c','b']);
  assert.equal(eventKstDate('2026-12-09T15:00:00+00:00'),'2026-12-10');
});
test('D-43 open-ended date ranges exclude invalid timestamps',()=>{
  assert.deepEqual(ids(query({startDate:'2026-12-10'})),['d','c','b']);
  assert.deepEqual(ids(query({endDate:'2026-12-10'})),['c','b','a']);
  for(const t of ['2026-02-30T00:00:00Z','2026-12-10T00:00:00',null]) assert.equal(eventKstDate(t),null);
});
test('D-43 date validation rejects reversed, malformed and non-calendar dates',()=>{
  for(const filters of [{startDate:'2026-12-11',endDate:'2026-12-10'},{startDate:'2026-02-30'},{endDate:'2026-2-01'},{startDate:'0000-01-01'}]) {
    assert.ok(validateEventFilters(filters)); assert.ok(query(filters).error); assert.equal(query(filters).rows.length,0);
  }
  assert.equal(validateEventFilters({startDate:'2024-02-29',endDate:'2024-02-29'}),null);
});
test('D-43 FIRE and SMOKE match case-normalized types',()=>{
  assert.deepEqual(ids(query({type:'FIRE'})),['c','a','e']);
  assert.deepEqual(ids(query({type:'SMOKE'})),['d','b']);
  assert.deepEqual(ids(query({type:'SMOKE'},[{...rows[1],eventType:'SMOKE'}])),['b']);
});
test('D-43 lifecycle filter remains separate from acknowledgement',()=>{
  assert.deepEqual(ids(query({status:'WARN'})),['b','a','e']);
  assert.deepEqual(ids(query({status:'CLEARED'})),['d','c']);
  assert.deepEqual(ids(query({status:'WARN'},[{...rows[0],acknowledgedAt:rows[1].triggeredAt}])),['a']);
});
test('D-43 filters combine with AND; empty results and invalid filters differ',()=>{
  assert.deepEqual(ids(query({startDate:'2026-12-10',endDate:'2026-12-10',type:'FIRE',status:'CLEARED'})),['c']);
  const empty=query({type:'SMOKE',status:'WARN',endDate:'2026-12-09'});
  assert.deepEqual(ids(empty),[]); assert.equal(empty.totalCount,5);assert.equal(empty.error,null);assert.equal(empty.active,true);
  assert.ok(query({status:'ACKNOWLEDGED'}).error); assert.ok(query({type:'OTHER'}).error);
});
test('D-43 duplicate IDs count once, conflicting state remains unknown',()=>{
  const a=rows[0], b={...a,status:'CLEARED',clearedAt:rows[2].clearedAt};
  const history=prepareEventHistory([a,{...a},b,rows[1]]);
  assert.equal(history.duplicateCount,2);assert.equal(history.conflictCount,1);
  assert.equal(filterEventHistory(history).totalCount,2);
  assert.deepEqual(ids(filterEventHistory(history,{status:'WARN'})),['b']);
  assert.deepEqual(ids(filterEventHistory(history,{status:'CLEARED'})),[]);
  assert.equal(filterEventHistory(history).rows.find(r=>r.alertId==='a').status,'UNKNOWN');
});
test('D-43 filtering and reset do not mutate shared state or active-alert counts',()=>{
  const initial=createInitialState(); const state=monitoringReducer(initial,{type:ACTION_TYPES.SET_SNAPSHOT,payload:{devices:[],alerts:rows}});
  const before=JSON.stringify(state); const count=selectActiveAlerts(state).length;
  query({type:'SMOKE'},state.alerts); assert.equal(JSON.stringify(state),before);assert.equal(selectActiveAlerts(state).length,count);
  assert.equal(query(DEFAULT_EVENT_FILTERS,state.alerts).rows.length,5);
});
test('D-43 live snapshot lifecycle update changes filtered result without losing detail revision',()=>{
  const previous=rows[0], next={...previous,status:'CLEARED',clearedAt:rows[2].clearedAt};
  let state=monitoringReducer(createInitialState(),{type:ACTION_TYPES.SET_SNAPSHOT,payload:{devices:[],alerts:[previous]}});
  const filters={status:'WARN'}; const revision=eventDetailRevision(state.alerts[0]);
  assert.deepEqual(ids(query(filters,state.alerts)),['a']);
  state=monitoringReducer(state,{type:ACTION_TYPES.SET_SNAPSHOT,payload:{devices:[],alerts:[next]}});
  assert.equal(query(filters,state.alerts).rows.length,0); assert.deepEqual(ids(query({status:'CLEARED'},state.alerts)),['a']);
  assert.notEqual(eventDetailRevision(state.alerts[0]),revision);
});
test('D-43 real Mock list and filtered detail use original Alert ID',async()=>{
  for(const scenario of ['normal','fire','smoke','offline','empty']) {
    const data=createMonitoringData(new ApiClient({useMock:true,mockScenario:scenario}));
    const alerts=await data.getAlerts(); const result=query({status:'WARN'},alerts);
    for(const row of result.rows) {
      const detail=await data.getAlertDetail(row.alertId);
      assert.equal(detail.alertId,row.alertId);assert.equal(detail.status,'WARN');
    }
    assert.equal(result.totalCount,prepareEventHistory(alerts).rows.length);
  }
});
