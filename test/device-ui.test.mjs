import test from 'node:test';
import assert from 'node:assert/strict';
import { getHeartbeat, parseLastSeen, formatElapsed, getDeviceView, isDeviceConnectionKnown, heartbeatWarnSeconds, performanceMetrics } from '../src/components/common/deviceStatus.js';
import { getOverviewStatus, measurement, isStale } from '../src/components/common/format.js';
import { createInitialState, monitoringReducer, selectActiveAlerts } from '../src/core/monitoringReducer.js';
import { MonitoringService, createSnapshotSource } from '../src/core/MonitoringService.js';
import { toDevice } from '../src/models/monitoring.js';
import { createMockHandler } from '../src/mocks/mockApi.js';
const now = Date.parse('2026-12-09T01:00:00Z');
const lastSeen = new Date(now-5000).toISOString();
const device = {deviceId:'d1',status:'ONLINE',cameraStatus:'OK',lastSeen,inferenceFps:15.5,cpuUsage:42,memoryUsage:61.5,temperature:52.3};
const options={now,warnSeconds:30};

test('D-21 heartbeat age and configurable inclusive threshold',()=>{
  assert.deepEqual(getHeartbeat(lastSeen,now,30),{kind:'current',elapsedSeconds:5});
  assert.equal(getHeartbeat(lastSeen,now+24999,30).kind,'current');
  assert.deepEqual(getHeartbeat(lastSeen,now+25000,30),{kind:'delayed',elapsedSeconds:30});
  assert.equal(heartbeatWarnSeconds('60'),60); assert.equal(heartbeatWarnSeconds(''),30); assert.equal(heartbeatWarnSeconds('-1'),30);
  assert.equal(formatElapsed(0),'0초 전'); assert.equal(formatElapsed(65),'1분 5초 전'); assert.equal(formatElapsed(86400),'1일 0시간 전');
});
test('D-21 missing, invalid and future timestamps are not current',()=>{
  for(const value of [null,'','garbage','2026-02-30T00:00:00Z','2026-12-09T01:00:00','2026-12-09T10:00:00+09:00']) {
    assert.equal(parseLastSeen(value),null); assert.equal(getHeartbeat(value,now,30).kind,'unknown');
  }
  assert.equal(parseLastSeen('2026-12-09T01:00:00.123456+00:00'),now+123);
  assert.equal(getHeartbeat(new Date(now+1000).toISOString(),now,30).kind,'future');
  assert.equal(formatElapsed(null),'미확인');
});
test('D-21 delayed ONLINE stays reported ONLINE, but connection KPI unknown',()=>{
  const old={...device,lastSeen:new Date(now-35000).toISOString()};
  const view=getDeviceView(old,options);
  assert.equal(view.connection.code,'ONLINE'); assert.equal(view.lastReported,true);
  assert.ok(view.issues.some(i=>i.code==='HEARTBEAT_DELAY')); assert.ok(!view.issues.some(i=>i.code==='OFFLINE'));
  assert.equal(isDeviceConnectionKnown(old,now,30),false); assert.equal(isDeviceConnectionKnown(device,now,30),true);
  assert.equal(isDeviceConnectionKnown({...old,status:'OFFLINE'},now,30),true);
});
test('D-21 separates reported device, camera and AI errors and unknown codes',()=>{
  const view=getDeviceView({...device,status:'ERROR',cameraStatus:'ERROR',aiStatus:'ERROR'},options);
  assert.deepEqual(view.issues.filter(i=>i.tone==='error').map(i=>i.code),['DEVICE_ERROR','CAMERA_ERROR','AI_ERROR']);
  const unknown=getDeviceView({...device,status:'MAINTENANCE',cameraStatus:'STARTING'},options);
  assert.equal(unknown.connection.code,'UNKNOWN'); assert.equal(unknown.camera.code,'UNKNOWN'); assert.equal(unknown.ai.code,'UNKNOWN');
  assert.equal(getDeviceView(device,{...options,stale:true}).lastReported,true);
  assert.equal(getDeviceView({...device,status:'OFFLINE'},options).lastReported,true);
});
test('D-21 performance preserves 0 and null, rejects invalid ranges and numeric strings',()=>{
  const rows=performanceMetrics({...device,inferenceFps:0,inferenceLatencyMs:null,cpuUsage:'42',memoryUsage:101,temperature:null});
  assert.deepEqual(rows.map(r=>r.value),[0,null,null,null,null]);
  assert.equal(measurement(rows[0].value,rows[0].unit),'0 FPS'); assert.equal(measurement(null),'N/A');
  assert.equal(performanceMetrics({...device,temperature:-10})[4].value,-10);
  assert.equal(performanceMetrics(device)[1].value,null);
});
test('D-21 Overview respects device freshness while preserving active alert priority',()=>{
  const state={...createInitialState(),hasSnapshot:true,connectionState:{status:'CONNECTED',isStale:false},devices:[device]};
  assert.equal(getOverviewStatus(state,now).label,'관제 데이터 정상 수신');
  assert.equal(getOverviewStatus(state,now+35000).label,'미확인');
  assert.equal(getOverviewStatus({...state,devices:[{...device,status:'ERROR'}]},now).label,'장치 장애');
  assert.equal(getOverviewStatus({...state,alerts:[{status:'WARN'}]},now+35000).label,'활성 경보');
});
test('D-21 HEALTH triggers canonical validated REST and updates displayed measurements without clearing alerts',async()=>{
  const ws={subscribe(h){this.h=h;return()=>{this.h=null}},connect(){},disconnect(){}};
  let raw={device_id:'d1',device_name:'JetRover',status:'ONLINE',last_seen:lastSeen,model_version:'v1',camera_status:'OK',inference_fps:15.5,cpu_usage:42,memory_usage:61.5,temperature:52.3};
  const source=createSnapshotSource({getDevices:async()=>[toDevice(raw)],getAlerts:async()=>[{alertId:'a1',status:'WARN',deviceId:'d1'}]});
  let state=createInitialState(); const service=new MonitoringService(source,ws,a=>{state=monitoringReducer(state,a)});
  await service.initialize(); ws.h({type:'CONNECTION_ESTABLISHED'}); await service.running;
  raw={...raw,last_seen:new Date(now).toISOString(),camera_status:'ERROR',inference_fps:0,temperature:null};
  ws.h({type:'HEALTH',data:{device_id:'d1',inference_fps:999}}); await service.running;
  assert.equal(state.devices[0].lastSeen,raw.last_seen); assert.equal(state.devices[0].cameraStatus,'ERROR');
  assert.equal(performanceMetrics(state.devices[0])[0].value,0); assert.equal(state.performance.d1.inferenceFps,0);
  assert.equal(state.performance.d1.temperature,null); assert.equal(selectActiveAlerts(state).length,1);
  ws.h({type:'CONNECTION_LOST'}); assert.equal(isStale(state),true); assert.equal(selectActiveAlerts(state).length,1); service.dispose();
});
test('D-21 Mock timestamps represent initial simulated report, not every REST read',async()=>{
  const handler=createMockHandler('normal');
  const [first]=await (await handler('/api/v1/devices')).json();
  const [second]=await (await handler('/api/v1/devices')).json();
  assert.equal(first.last_seen,second.last_seen); assert.equal(getHeartbeat(first.last_seen,Date.now(),30).kind,'current');
  const [offline]=await (await createMockHandler('offline')('/api/v1/devices')).json();
  assert.equal(offline.status,'OFFLINE'); assert.equal(getHeartbeat(offline.last_seen,Date.now(),30).kind,'delayed');
});
