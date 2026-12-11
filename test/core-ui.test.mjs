import test from 'node:test';
import assert from 'node:assert/strict';
import { MonitoringService, createSnapshotSource, normalizeDetection } from '../src/core/MonitoringService.js';
import { MockWebSocketClient } from '../src/core/MockWebSocketClient.js';
import { measurement, eventType, isStale } from '../src/components/common/format.js';

const snapshot = { devices: [{ deviceId:'d1' }], alerts: [{ alertId:'a1', status:'WARN' }] };

class FakeWs {
  subscribe(h) { this.h=h; return () => { this.h=null; }; }
  connect() { this.connectCount=(this.connectCount??0)+1; }
  disconnect() { this.closed=true; }
  emit(e) { this.h?.(e); }
}

function setup(read = async () => snapshot, ws = new FakeWs()) {
  const actions=[];
  const service=new MonitoringService({ getOverview:read },ws,a=>actions.push(a));
  return { actions, service, ws, last: type => actions.findLast(a=>a.type===type)?.payload };
}

const defer = () => { let resolve; const promise=new Promise(r=>resolve=r); return {promise, resolve}; };

test('snapshot adapter uses validated list methods, not aggregate overview',async()=>{
  const api=createSnapshotSource({getDevices:async()=>snapshot.devices,getAlerts:async()=>snapshot.alerts,getOverview:()=>{throw Error('wrong API')}});
  assert.deepEqual(await api.getOverview(),snapshot);
});

test('REST success without WS open stays stale; first WS open synchronizes',async()=>{
  const {service,ws,last}=setup(); await service.initialize();
  assert.equal(last('SET_SNAPSHOT').alerts[0].status,'WARN'); assert.equal(last('SET_CONNECTION_STATUS').isStale,true);
  ws.emit({type:'CONNECTION_ESTABLISHED'}); await service.running;
  assert.deepEqual(last('SET_CONNECTION_STATUS'),{status:'CONNECTED',isStale:false}); service.dispose();
});

test('loss preserves last alerts, reconnect refreshes',async()=>{
  let result=snapshot; const {service,ws,last}=setup(async()=>result); await service.initialize();
  ws.emit({type:'CONNECTION_ESTABLISHED'}); await service.running;
  ws.emit({type:'CONNECTION_LOST'}); assert.equal(last('SET_CONNECTION_STATUS').isStale,true); assert.equal(last('SET_SNAPSHOT').alerts[0].status,'WARN');
  result={...snapshot,alerts:[{alertId:'a1',status:'CLEARED'}]}; ws.emit({type:'CONNECTION_RESTORED'}); await service.running;
  assert.equal(last('SET_SNAPSHOT').alerts[0].status,'CLEARED'); service.dispose();
});

test('partial WS events trigger canonical REST read and coalesce while pending',async()=>{
  let count=0, gate=null; const {service,ws,last}=setup(async()=>{count++; return gate ? gate.promise : snapshot;});
  await service.initialize(); ws.emit({type:'CONNECTION_ESTABLISHED'}); await service.running;
  gate=defer(); ws.emit({type:'CLEARED',data:{alert_id:'a1'}}); await Promise.resolve();
  ws.emit({type:'ACKNOWLEDGED',data:{alert_id:'a1'}}); ws.emit({type:'HEALTH',data:{device_id:'d1'}});
  const promise=service.running; gate.resolve({...snapshot,alerts:[{alertId:'a1',status:'CLEARED'}]}); await promise;
  assert.equal(count,4); assert.equal(last('SET_SNAPSHOT').alerts[0].status,'CLEARED'); service.dispose();
});

test('REST refresh failure retains snapshot and marks stale',async()=>{
  let fail=false; const {service,ws,last}=setup(async()=>{if(fail)throw Error('timeout');return snapshot;});
  await service.initialize(); ws.emit({type:'CONNECTION_ESTABLISHED'}); await service.running;
  fail=true; await service.refreshData(); assert.equal(last('SET_ERROR'),'timeout'); assert.equal(last('SET_SNAPSHOT').alerts[0].status,'WARN'); assert.equal(last('SET_CONNECTION_STATUS').isStale,true); service.dispose();
});

test('cleanup prevents late request dispatch and disconnects',async()=>{
  const gate=defer(); const {service,ws,actions}=setup(()=>gate.promise); const p=service.initialize(); await Promise.resolve(); service.dispose(); const count=actions.length; gate.resolve(snapshot); await p; assert.equal(actions.length,count); assert.equal(ws.closed,true); assert.equal(ws.h,null);
});

test('mock transport only supplies frames in active online scenarios',async()=>{
  for(const [scenario,want] of [['normal',0],['fire',1],['smoke',1],['device-error',0],['offline',0],['empty',0]]){
    const ws=new MockWebSocketClient(scenario); const events=[]; ws.subscribe(e=>events.push(e)); ws.connect(); await Promise.resolve(); assert.equal(events[0].type,'CONNECTION_ESTABLISHED'); assert.equal(events.filter(e=>e.type==='DETECTION').length,want); ws.disconnect();
  }
});

test('mock disconnect suppresses deferred connect signal',async()=>{const ws=new MockWebSocketClient('fire'); let count=0; ws.subscribe(()=>count++); ws.connect(); ws.disconnect(); await Promise.resolve(); assert.equal(count,0);});

test('detection validates confidence and explicitly clears empty frame',()=>{
  const payload={device_id:'d1',detected_at:'2026-12-08T00:00:00Z',detections:[{class_name:'fire',confidence:0,bbox:[0,0,1,1]}]}; assert.equal(normalizeDetection(payload,'MOCK').detections[0].confidence,0); assert.equal(normalizeDetection({...payload,detections:[]},'BACKEND').detections.length,0); assert.equal(normalizeDetection({...payload,detections:[{class_name:'fire',confidence:2}]},'BACKEND'),null);
});

test('UI data helpers preserve zero and prefer canonical eventType',()=>{assert.equal(measurement(0,' FPS'),'0 FPS');assert.equal(measurement(null),'N/A');assert.equal(eventType({eventType:'fire',type:'smoke'}),'FIRE');assert.equal(isStale({hasSnapshot:true,connectionState:{status:'CONNECTED',isStale:false}}),false);assert.equal(isStale({hasSnapshot:true,connectionState:{status:'CONNECTED',isStale:false},isLoading:true}),true);});

// D-18: data freshness and recovery behavior.
import { getOverviewStatus } from '../src/components/common/format.js';
import { createInitialState, monitoringReducer, selectActiveAlerts } from '../src/core/monitoringReducer.js';
import { ApiClient } from '../src/core/ApiClient.js';
import { createMonitoringData } from '../src/core/monitoringData.js';

test('D-18 retry restores latest snapshot and keeps previous alert on failure', async () => {
  let fail = false;
  let state = createInitialState();
  const ws = new FakeWs();
  const service = new MonitoringService({ getOverview: async () => { if (fail) throw Error('timeout'); return snapshot; } }, ws, a => { state = monitoringReducer(state, a); });
  await service.initialize(); ws.emit({type:'CONNECTION_ESTABLISHED'}); await service.running;
  fail = true; assert.equal(await service.refreshData(), false);
  assert.equal(selectActiveAlerts(state).length, 1); assert.equal(getOverviewStatus(state).label, '관제 장애'); assert.equal(isStale(state), true);
  fail = false; assert.equal(await service.refreshData(), true); assert.equal(state.error, null); assert.equal(isStale(state), false); assert.equal(selectActiveAlerts(state).length, 1);
  service.dispose();
});

test('D-18 does not claim normal before snapshot, offline, unknown or empty', () => {
  const state = { ...createInitialState(), hasSnapshot: true, connectionState: { status:'CONNECTED', isStale:false }, devices:[{ status:'ONLINE', cameraStatus:'OK', lastSeen:'2026-12-02T00:00:00Z' }] };
  assert.equal(getOverviewStatus(state, Date.parse('2026-12-02T00:00:05Z')).label, '관제 데이터 정상 수신');
  assert.equal(getOverviewStatus(createInitialState()).label,'미확인');
  assert.equal(getOverviewStatus({...state, devices:[]}).label,'미확인');
  assert.equal(getOverviewStatus({...state, devices:[{status:'OFFLINE'}]}).label,'장치 장애');
  assert.equal(getOverviewStatus({...state, devices:[{status:'ONLINE',cameraStatus:null}]}).label,'미확인');
  assert.equal(getOverviewStatus({...state, alerts:[{status:'UNKNOWN'}]}).label,'미확인');
  assert.equal(getOverviewStatus({...state, alerts:[{status:'WARN'}]}).label,'활성 경보');
});

test('D-18 detection does not change last snapshot time', () => {
  const state = monitoringReducer(createInitialState(), {type:'SET_SNAPSHOT',payload:snapshot,meta:{receivedAt:'2026-12-08T00:00:00Z'}});
  const next = monitoringReducer(state,{type:'UPDATE_DETECTION',payload:{deviceId:'d1',detectedAt:'2026-12-08T00:01:00Z',detections:[]},meta:{receivedAt:'2026-12-08T00:01:00Z'}});
  assert.equal(next.lastSnapshotAt,state.lastSnapshotAt);
  assert.notEqual(next.lastUpdatedAt,state.lastUpdatedAt);
});

test('D-18 provider wiring with actual mock API and WS can initialize snapshot and detection', async () => {
  const data = createMonitoringData(new ApiClient({useMock:true,mockScenario:'fire'}));
  const ws = new MockWebSocketClient('fire');
  let state = createInitialState();
  const service = new MonitoringService(createSnapshotSource(data),ws,a=>{state=monitoringReducer(state,a)},{isMock:true});
  await service.initialize();
  assert.equal(state.hasSnapshot,true); assert.equal(isStale(state),false); assert.equal(selectActiveAlerts(state).length,1);
  assert.equal(state.detections['jetrover-01'].source,'MOCK');
  assert.equal((await data.getAlertDetail('alert-fire-01')).detection.detectionId,'det-fire-01');
  service.dispose(); assert.equal(ws.handlers.size,0);
});
