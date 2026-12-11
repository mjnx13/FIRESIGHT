import test from 'node:test';
import assert from 'node:assert/strict';
import { MonitoringService, normalizeDetection } from '../src/core/MonitoringService.js';
import { ACTION_TYPES as A, createInitialState, monitoringReducer, selectActiveAlerts, isNewerDetection } from '../src/core/monitoringReducer.js';

const t1 = '2026-12-10T05:30:01Z';
const t2 = '2026-12-10T05:30:05Z';
const t3 = '2026-12-10T05:30:06Z';
const warn = {alertId:'a1',deviceId:'d1',status:'WARN'};
const snapshot = (status = 'WARN') => ({devices:[{deviceId:'d1'},{deviceId:'d2'}],alerts:[{...warn,status}]});
const event = (at, {deviceId='d1', kind='fire', empty=false} = {}) => ({type:'DETECTION',data:{device_id:deviceId,detected_at:at,detections:empty?[]:[{detection_id:'det1',class_name:kind,confidence:.94,bbox:[0,0,1,1]}]}});
const stateEvent = (id, type='ALERT') => ({type,event_id:id,data:{alert_id:'a1'}});
const deferred = () => {let resolve; const promise = new Promise(r=>{resolve=r}); return {promise,resolve};};
class Socket {
  subscribe(fn){this.fn=fn;return ()=>{this.fn=null;};}
  connect(){this.emit({type:'CONNECTION_ESTABLISHED'});}
  disconnect(){}
  emit(e){this.fn?.(e);}
}
async function setup(t, read=async()=>snapshot()) {
  let state=createInitialState(), reads=0;
  const actions=[], ws=new Socket();
  const service=new MonitoringService({getOverview:()=>{reads++;return read();}},ws,a=>{actions.push(a);state=monitoringReducer(state,a);});
  t.after(()=>service.dispose());
  await service.initialize();
  return {service,ws,actions,get state(){return state;},get reads(){return reads;}};
}

test('D-33-01/02 newer frame wins per device, late and duplicate frames do not dispatch',async t=>{
  const h=await setup(t);
  h.ws.emit(event(t2)); h.ws.emit(event(t1,{kind:'smoke'})); h.ws.emit(event(t2));
  assert.equal(h.state.detections.d1.detections[0].className,'fire');
  assert.equal(h.actions.filter(a=>a.type===A.UPDATE_DETECTION).length,1);
  h.ws.emit(event(t1,{deviceId:'d2',kind:'smoke'}));
  assert.equal(h.state.detections.d2.detectedAt,t1);
  assert.equal(h.state.detections.d1.detectedAt,t2);
});
test('D-33-03 equivalent offsets/fractions are duplicates; microsecond order is preserved',()=>{
  assert.equal(isNewerDetection('2026-12-10T14:30:05.100000+09:00','2026-12-10T05:30:05.1Z'),false);
  assert.equal(isNewerDetection('2026-12-10T05:30:05.100002Z','2026-12-10T05:30:05.100001Z'),true);
  assert.equal(isNewerDetection('2026-12-10T05:30:05.100001Z','2026-12-10T05:30:05.100002Z'),false);
  assert.equal(isNewerDetection('2026-12-10T05:30:05.9Z','2026-12-10T05:30:05.89Z'),true);
  assert.equal(isNewerDetection('2026-12-10T00:00:00+09:00','2026-12-09T15:00:00Z'),false);
});
test('D-33 rejects invalid calendar dates and timestamps without timezone',()=>{
  for(const at of ['2026-02-30T05:30:05Z','2026-12-10T05:30:05','2026-12-10','2026-12-10T24:00:00Z',null]) assert.equal(normalizeDetection(event(at).data,'BACKEND'),null);
  assert.ok(normalizeDetection(event('2024-02-29T05:30:05Z').data,'BACKEND'));
});
test('D-33 reducer independently rejects stale and equal timestamps',()=>{
  const action=at=>({type:A.UPDATE_DETECTION,payload:{deviceId:'d1',detectedAt:at,detections:[]},meta:{receivedAt:t3}});
  const state=monitoringReducer(createInitialState(),action(t2));
  assert.equal(monitoringReducer(state,action(t1)),state);
  assert.equal(monitoringReducer(state,action(t2)),state);
  assert.equal(monitoringReducer(state,action(null)),state);
  const cleared=monitoringReducer(state,{type:A.CLEAR_DETECTIONS});
  assert.deepEqual(cleared.detections,{});
  assert.equal(monitoringReducer(cleared,action(t2)),cleared);
  assert.equal(monitoringReducer(cleared,action(t3)).detections.d1.detectedAt,t3);
});
test('D-33 REST snapshot cannot replace live detection, even with obsolete detection map',async t=>{
  const gate=deferred(); let pending=false;
  const h=await setup(t,()=>pending?gate.promise:Promise.resolve(snapshot()));
  pending=true; const read=h.service.refreshData(); await Promise.resolve();
  h.ws.emit(event(t2));
  gate.resolve({...snapshot(),detections:{d1:normalizeDetection(event(t1).data,'BACKEND')}});
  await read;
  assert.equal(h.state.detections.d1.detectedAt,t2);
});
test('D-33 newer empty detection clears objects only; old empty detection cannot clear new objects',async t=>{
  const h=await setup(t);
  h.ws.emit(event(t2)); h.ws.emit(event(t1,{empty:true}));
  assert.equal(h.state.detections.d1.detections.length,1);
  h.ws.emit(event(t3,{empty:true}));
  assert.equal(h.state.detections.d1.detections.length,0);
  assert.equal(selectActiveAlerts(h.state).length,1);
});
test('D-33-04 duplicate event IDs before, during and after refresh do not cause extra REST reads',async t=>{
  let gate=null; const h=await setup(t,()=>gate?gate.promise:Promise.resolve(snapshot()));
  const baseline=h.reads; gate=deferred();
  h.ws.emit(stateEvent('e1')); h.ws.emit(stateEvent('e1')); await Promise.resolve();
  h.ws.emit(stateEvent('e1')); gate.resolve(snapshot()); await h.service.running;
  h.ws.emit(stateEvent('e1')); assert.equal(h.service.running,null);
  assert.equal(h.reads,baseline+1);
});
test('D-33-04 ID-less and distinct state events during request coalesce into one follow-up',async t=>{
  let gate=null; const h=await setup(t,()=>gate?gate.promise:Promise.resolve(snapshot('CLEARED')));
  const baseline=h.reads; gate=deferred(); h.ws.emit(stateEvent('e1')); await Promise.resolve();
  h.ws.emit(stateEvent('e2','CLEARED')); h.ws.emit(stateEvent(undefined)); h.ws.emit(stateEvent(undefined));
  gate.resolve(snapshot('CLEARED')); await h.service.running;
  assert.equal(h.reads,baseline+2); assert.equal(selectActiveAlerts(h.state).length,0);
  h.ws.emit(stateEvent(undefined)); await h.service.running;
  assert.equal(h.reads,baseline+3);
});
test('D-33 failed REST read permits same event retransmission to retry',async t=>{
  let fail=false; const h=await setup(t,async()=>{if(fail)throw Error('unavailable');return snapshot('CLEARED');});
  fail=true; h.ws.emit(stateEvent('e1')); assert.equal(await h.service.running,false);
  assert.equal(h.state.connectionState.isStale,true);
  fail=false; h.ws.emit(stateEvent('e1')); assert.equal(await h.service.running,true);
  assert.equal(h.state.error,null);
});
test('D-33-05 reconnect clears visible frame but retains watermark; newer frame accepted',async t=>{
  const h=await setup(t); h.ws.emit(event(t2));
  h.ws.emit({type:'CONNECTION_LOST'}); assert.equal(h.state.connectionState.isStale,true);
  assert.equal(h.state.detections.d1.detectedAt,t2); assert.equal(selectActiveAlerts(h.state).length,1);
  h.ws.emit(event(t3)); // disconnected event ignored
  h.ws.emit({type:'CONNECTION_RESTORED'});
  h.ws.emit(event(t1)); h.ws.emit(event(t2)); await h.service.running;
  assert.deepEqual(h.state.detections,{}); assert.equal(selectActiveAlerts(h.state).length,1);
  h.ws.emit(event(t3)); assert.equal(h.state.detections.d1.detectedAt,t3);
});
test('D-33 reconnect discards previous connection REST result and preserves new frame',async t=>{
  let gate=null; const h=await setup(t,()=>gate?gate.promise:Promise.resolve(snapshot('CLEARED')));
  gate=deferred(); h.ws.emit(stateEvent('e1')); await Promise.resolve();
  const old=gate; gate=null; h.ws.emit({type:'CONNECTION_LOST'}); h.ws.emit({type:'CONNECTION_RESTORED'});
  h.ws.emit(event(t3)); old.resolve(snapshot('WARN')); await h.service.running;
  assert.equal(h.state.alerts[0].status,'CLEARED'); assert.equal(h.state.detections.d1.detectedAt,t3);
  assert.equal(h.state.connectionState.isStale,false);
});
test('D-33 event ID cache resets per connection and stays bounded',async t=>{
  const h=await setup(t); const baseline=h.reads;
  for(let i=0;i<1050;i++) h.ws.emit(stateEvent('e'+i)); await h.service.running;
  assert.equal(h.reads,baseline+1); assert.equal(h.service.seenStateEvents.size,1024);
  h.ws.emit({type:'CONNECTION_LOST'}); h.ws.emit({type:'CONNECTION_RESTORED'}); await h.service.running;
  h.ws.emit(stateEvent('e1049')); await h.service.running; assert.equal(h.reads,baseline+3);
});
