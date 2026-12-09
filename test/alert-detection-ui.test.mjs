import test from 'node:test';
import assert from 'node:assert/strict';
import { alertView, detectionGroups, isFrameStale, recentCleared } from '../src/components/common/alertDetectionView.js';
import { normalizeTemporal } from '../src/models/temporal.js';
import { normalizeDetection, MonitoringService, createSnapshotSource } from '../src/core/MonitoringService.js';
import { MockWebSocketClient } from '../src/core/MockWebSocketClient.js';
import { ApiClient } from '../src/core/ApiClient.js';
import { createMonitoringData } from '../src/core/monitoringData.js';
import { createInitialState, monitoringReducer, selectActiveAlerts } from '../src/core/monitoringReducer.js';

const timestamp='2026-12-02T04:04:00Z';
const alert={alertId:'a1',deviceId:'d1',detectionId:'det1',eventType:'fire',status:'WARN',acknowledgedAt:null,triggeredAt:timestamp};
const raw={device_id:'d1',detected_at:timestamp,detections:[{detection_id:'det1',class_name:'fire',confidence:0.94,bbox:[0,0,1,1]}]};
const frame=normalizeDetection(raw,'BACKEND');

test('D-19 fire/smoke distinguish type from lifecycle and acknowledgement',()=>{
  assert.deepEqual(alertView(alert).type,{code:'FIRE',label:'화염',tone:'fire'});
  const ack=alertView({...alert,eventType:'smoke',acknowledgedAt:timestamp});
  assert.equal(ack.type.code,'SMOKE'); assert.equal(ack.ack,'acknowledged'); assert.equal(ack.lifecycle,'WARN');
  assert.equal(alertView({...alert,status:'CLEARED',acknowledgedAt:timestamp}).lifecycle,'CLEARED');
  assert.equal(alertView({...alert,acknowledgedAt:'invalid'}).ack,'unknown');
  assert.equal(alertView({...alert,eventType:'other',status:'ACKNOWLEDGED'}).lifecycle,'UNKNOWN');
});
test('D-19 confidence only from matching device, detection ID and class, including zero',()=>{
  assert.equal(alertView(alert,[frame]).confidence,.94);
  assert.equal(alertView({...alert,detectionId:'other'},[frame]).confidence,null);
  assert.equal(alertView({...alert,deviceId:'other'},[frame]).confidence,null);
  assert.equal(alertView({...alert,eventType:'smoke'},[frame]).confidence,null);
  assert.equal(alertView({...alert,detectionId:null},[frame]).confidence,null);
  assert.equal(alertView(alert,[normalizeDetection({...raw,detections:[{...raw.detections[0],confidence:0}]},'BACKEND')]).confidence,0);
});
test('D-19 recent cleared is separate and sorted without modifying source list',()=>{
  const rows=[alert,{...alert,alertId:'a2',status:'CLEARED',clearedAt:timestamp},{...alert,alertId:'a3',status:'CLEARED',clearedAt:'2026-12-02T04:05:00Z'}];
  assert.deepEqual(recentCleared(rows).map(a=>a.alertId),['a3','a2']);
  assert.equal(rows[0].status,'WARN'); assert.equal(recentCleared(rows,1).length,1);
});
test('D-20 groups distinguish missing frame, empty detection, zero and max confidence',()=>{
  assert.equal(detectionGroups(null)[0].received,false);
  const empty=detectionGroups({detections:[]}); assert.equal(empty[0].received,true);assert.equal(empty[0].confidence,null);
  const groups=detectionGroups({detections:[{className:'fire',confidence:0},{className:'FIRE',confidence:.6},{className:'smoke',confidence:0}]});
  assert.equal(groups[0].count,2); assert.equal(groups[0].confidence,.6);assert.equal(groups[1].confidence,0);
});
test('D-20 temporal frame counts and ratio do not infer Edge result',()=>{
  assert.deepEqual(normalizeTemporal({frames:[1,0,true,false],hit_count:2,total_frames:4}),{kind:'ready',frames:[1,0,1,0],hits:2,total:4,ratio:.5,result:null});
  assert.equal(normalizeTemporal({frames:[1,1,1],result:'NORMAL'}).result,'NORMAL');
  assert.equal(normalizeTemporal({frames:[0,0],result:'WARN'}).result,'WARN');
});
test('D-20 missing/malformed temporal handled without discarding a valid detection',()=>{
  assert.equal(normalizeTemporal(null).kind,'missing');
  for(const v of [[],{}, {frames:[]},{frames:[2]},{frames:['1']},{frames:[1],hit_count:0},{frames:[1],total_frames:2},{frames:[1],result:'other'},{frames:Array(301).fill(1)}]) assert.equal(normalizeTemporal(v).kind,'invalid');
  const f=normalizeDetection({...raw,temporal:{frames:[2]}},'BACKEND');
  assert.equal(f.detections.length,1);assert.equal(f.temporal.kind,'invalid');
});
test('D-20 stale follows transport, heartbeat, camera and AI, no claim for continuous feed',()=>{
  const device={deviceId:'d1',status:'ONLINE',cameraStatus:'OK',lastSeen:timestamp}; const now=Date.parse(timestamp)+1000;
  assert.equal(isFrameStale(frame,device,false,now),false);
  assert.equal(isFrameStale(frame,device,true,now),true);
  assert.equal(isFrameStale(frame,device,false,now+60000),true);
  for(const d of [null,{...device,status:'OFFLINE'},{...device,cameraStatus:'ERROR'},{...device,cameraStatus:'UNKNOWN'},{...device,aiStatus:'ERROR'}])assert.equal(isFrameStale(frame,d,false,now),true);
});
test('D-19/20 Mock scenarios through ApiClient, service and reducer',async()=>{
  for(const [scenario,active,hits] of [['fire',1,8],['smoke',1,7],['normal',0,null],['offline',1,null],['empty',0,null],['device-error',0,null]]){
    let state=createInitialState();const ws=new MockWebSocketClient(scenario);
    const data=createMonitoringData(new ApiClient({useMock:true,mockScenario:scenario}));
    const service=new MonitoringService(createSnapshotSource(data),ws,a=>{state=monitoringReducer(state,a)},{isMock:true});
    await service.initialize();
    assert.equal(selectActiveAlerts(state).length,active,scenario);
    const frames=Object.values(state.detections);assert.equal(frames.length,hits===null?0:1,scenario);
    if(hits!==null){assert.equal(frames[0].temporal.hits,hits);assert.equal(frames[0].source,'MOCK');assert.equal(frames[0].temporal.result,'WARN');assert.equal(alertView(selectActiveAlerts(state)[0],frames).confidence,scenario==='fire'?.94:.83);}
    if(scenario==='smoke')assert.equal(alertView(selectActiveAlerts(state)[0]).ack,'acknowledged');
    if(scenario==='normal')assert.equal(recentCleared(state.alerts).length,1);
    service.dispose();
  }
});
test('D-19/20 acknowledgement, empty frame, disconnection do not clear warning; canonical CLEARED does',async()=>{
  let rows=[alert], state=createInitialState();const ws=new MockWebSocketClient('empty');
  const service=new MonitoringService({getOverview:async()=>({devices:[],alerts:rows})},ws,a=>{state=monitoringReducer(state,a)});
  await service.initialize();
  rows=[{...alert,acknowledgedAt:timestamp}];ws.emit({type:'ACKNOWLEDGED',data:{alert_id:'a1'}});await service.running;
  assert.equal(selectActiveAlerts(state).length,1);assert.equal(alertView(state.alerts[0]).ack,'acknowledged');
  ws.emit({type:'DETECTION',data:{...raw,detections:[],temporal:{frames:[0,0],result:'NORMAL'}}});
  assert.equal(selectActiveAlerts(state).length,1);assert.equal(state.detections.d1.detections.length,0);
  ws.emit({type:'CONNECTION_LOST'});assert.equal(selectActiveAlerts(state).length,1);
  rows=[{...rows[0],status:'CLEARED',clearedAt:timestamp}];ws.emit({type:'CONNECTION_RESTORED'});await service.running;
  assert.equal(selectActiveAlerts(state).length,0);assert.equal(recentCleared(state.alerts).length,1);
  service.dispose();
});
