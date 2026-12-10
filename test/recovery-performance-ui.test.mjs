import test from 'node:test';
import assert from 'node:assert/strict';
import { getDeviceView, performanceMetrics } from '../src/components/common/deviceStatus.js';
import { collectPerformance, chartSegments, markPerformanceGap, HISTORY_LIMIT } from '../src/core/performanceHistory.js';
import { MonitoringService } from '../src/core/MonitoringService.js';
import { monitoringReducer, createInitialState, selectActiveAlerts } from '../src/core/monitoringReducer.js';
import { WebSocketClient } from '../src/core/WebSocketClient.js';
import { MockWebSocketClient } from '../src/core/MockWebSocketClient.js';
import { createMockHandler } from '../src/mocks/mockApi.js';
import { isStale } from '../src/components/common/format.js';
const t0=Date.parse('2026-12-09T00:00:00Z');
const iso=ms=>new Date(ms).toISOString();
const device=(ms=t0, patch={})=>({deviceId:'d1',status:'ONLINE',cameraStatus:'OK',lastSeen:iso(ms),inferenceFps:0,cpuUsage:40,memoryUsage:65,temperature:45,...patch});

test('D-24 specific codes, simultaneous faults, unknown and historical state',()=>{
  const view=getDeviceView(device(t0,{status:'ERROR',cameraStatus:'ERROR',aiStatus:'ERROR'}),{now:t0+1000});
  assert.deepEqual([view.connection.code,view.camera.code,view.ai.code],['DEVICE_ERROR','CAMERA_ERROR','AI_ERROR']);
  assert.equal(new Set([view.connection.tone,view.camera.tone,view.ai.tone]).size,3);
  const offline=getDeviceView(device(t0,{status:'OFFLINE'}),{now:t0+1000});
  assert.equal(offline.connection.tone,'offline'); assert.equal(offline.lastReported,true);
  const unknown=getDeviceView(device(t0,{lastSeen:null,cameraStatus:null}),{now:t0+1000});
  assert.ok(unknown.issues.some(i=>i.status.code==='NO_HEARTBEAT'));
  assert.equal(unknown.ai.code,'UNKNOWN');
  const delay=getDeviceView(device(),{now:t0+35000,warnSeconds:30});
  assert.equal(delay.connection.code,'ONLINE'); assert.ok(delay.issues.some(i=>i.status.code==='HEARTBEAT_DELAY'));
});
test('D-26 history uses distinct report time, preserves zeros, rejects future and offline samples, bounds per device',()=>{
  let h={};
  h=collectPerformance(h,[device()],iso(t0+100));
  h=collectPerformance(h,[device()],iso(t0+200)); assert.equal(h.d1.length,1);
  h=collectPerformance(h,[device(t0+5000)],iso(t0+100)); assert.equal(h.d1.length,1);
  h=collectPerformance(h,[device(t0+1000,{status:'OFFLINE'})],iso(t0+2000)); assert.equal(h.d1.length,1);
  assert.equal(h.d1[0].values.fps,0); assert.equal(h.d1[0].values.latency,null);
  for(let i=1;i<80;i++)h=collectPerformance(h,[device(t0+i*1000)],iso(t0+i*1000+100));
  assert.equal(h.d1.length,HISTORY_LIMIT); assert.equal(h.d1.at(-1).timestamp,t0+79000);
  h=collectPerformance(h,[device(t0+1000)],iso(t0+80000)); assert.equal(h.d1.at(-1).timestamp,t0+79000);
  assert.equal(performanceMetrics(device())[1].value,null);
});
test('D-26 missing values and communication gaps split graph lines, repeat reports do not consume break',()=>{
  let h=collectPerformance({},[device()],iso(t0+100));
  h=markPerformanceGap(h);
  h=collectPerformance(h,[device()],iso(t0+200));
  h=collectPerformance(h,[device(t0+1000)],iso(t0+1500));
  h=collectPerformance(h,[device(t0+2000,{inferenceFps:null})],iso(t0+2500));
  h=collectPerformance(h,[device(t0+3000,{inferenceFps:12})],iso(t0+3500));
  assert.deepEqual(chartSegments(h.d1,'fps').map(s=>s.map(p=>p.value)),[[0],[0],[12]]);
  assert.deepEqual(chartSegments(h.d1,'latency'),[]);
});
class FakeSocket {
  static CLOSED=3; static CONNECTING=0; static OPEN=1; static instances=[];
  constructor(){this.readyState=0;FakeSocket.instances.push(this);}
  open(){this.readyState=1;this.onopen?.();}
  close(){this.readyState=3;this.onclose?.({code:1006,reason:'test'});}
}
test('D-25 WebSocket schedules auto retry, manual retry cancels timer and avoids duplicate sockets',t=>{
  const original=globalThis.WebSocket; globalThis.WebSocket=FakeSocket; t.after(()=>{globalThis.WebSocket=original;});
  FakeSocket.instances=[]; const ws=new WebSocketClient('ws://example.invalid');t.after(()=>ws.disconnect());
  const events=[]; ws.subscribe(e=>events.push(e.type)); ws.connect(); FakeSocket.instances[0].open(); FakeSocket.instances[0].close();
  assert.equal(ws.connectionStatus,'RECONNECTING'); assert.notEqual(ws.retryTimer,null); assert.ok(events.includes('CONNECTION_RETRYING'));
  assert.equal(ws.reconnectNow(),true); assert.equal(ws.retryTimer,null); assert.equal(FakeSocket.instances.length,2);
  assert.equal(ws.reconnectNow(),false); assert.equal(FakeSocket.instances.length,2); FakeSocket.instances[1].open();
  assert.equal(events.at(-1),'CONNECTION_RESTORED'); assert.equal(ws.reconnectNow(),false);
});
class ServiceSocket {
  subscribe(h){this.h=h;return()=>{this.h=null;};} connect(){} disconnect(){}
  reconnectNow(){this.h({type:'CONNECTION_RETRYING'});return true;}
  emit(type){this.h({type});}
}
test('D-25/27 retry preserves alert on failure and reconnect sync restores latest data',async()=>{
  let state=createInitialState(), fail=false, alertStatus='WARN'; const ws=new ServiceSocket();
  const service=new MonitoringService({getOverview:async()=>{if(fail)throw Error('offline');return {devices:[device()],alerts:[{alertId:'a1',status:alertStatus}]};}},ws,a=>{state=monitoringReducer(state,a);});
  await service.initialize();ws.emit('CONNECTION_ESTABLISHED');await service.running;
  ws.emit('CONNECTION_LOST');ws.emit('CONNECTION_RETRYING');assert.equal(state.connectionState.status,'RECONNECTING');assert.equal(selectActiveAlerts(state).length,1);assert.equal(isStale(state),true);
  fail=true;assert.equal(await service.retryData(),false);assert.equal(selectActiveAlerts(state).length,1);assert.equal(state.error,'offline');
  assert.equal(service.reconnectNow(),true);fail=false;alertStatus='CLEARED';ws.emit('CONNECTION_RESTORED');await service.running;
  assert.equal(state.connectionState.status,'CONNECTED');assert.equal(state.error,null);assert.equal(selectActiveAlerts(state).length,0);assert.equal(isStale(state),false);service.dispose();
});
test('D-25 ignores a pre-disconnect in-flight snapshot and coalesces manual retry',async()=>{
  let state=createInitialState(), gate=null; const ws=new ServiceSocket();
  const service=new MonitoringService({getOverview:async()=>gate??{devices:[],alerts:[{alertId:'a1',status:'WARN'}]}},ws,a=>{state=monitoringReducer(state,a);});
  await service.initialize();ws.emit('CONNECTION_ESTABLISHED');await service.running;
  let resolve;gate=new Promise(r=>{resolve=r;});const p=service.retryData();await Promise.resolve();assert.equal(service.retryData(),p);
  ws.emit('CONNECTION_LOST');resolve({devices:[],alerts:[]});await p;assert.equal(selectActiveAlerts(state).length,1);assert.equal(isStale(state),true);service.dispose();
});
test('D-26 dedicated mock scenario changes measurements with simulated heartbeat, not each REST request',async()=>{
  let clock=t0;const handler=createMockHandler('performance',{clock:()=>clock});const read=async()=>(await (await handler('/api/v1/devices')).json())[0];
  const first=await read();assert.deepEqual(await read(),first);clock+=5000;const second=await read();assert.notEqual(second.last_seen,first.last_seen);assert.notEqual(second.inference_fps,first.inference_fps);
  const ws=new MockWebSocketClient('performance');ws.connect();await Promise.resolve();assert.notEqual(ws.healthTimer,null);ws.disconnect();assert.equal(ws.healthTimer,null);
});
