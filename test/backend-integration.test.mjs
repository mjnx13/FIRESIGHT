import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { ApiClient } from '../src/core/ApiClient.js';
import { WebSocketClient, isServerEvent } from '../src/core/WebSocketClient.js';
import { createMonitoringData } from '../src/core/monitoringData.js';
import { MonitoringService, createSnapshotSource } from '../src/core/MonitoringService.js';
import { createInitialState, monitoringReducer, selectActiveAlerts } from '../src/core/monitoringReducer.js';
import { prepareEventHistory, eventRowView, eventDetailRevision } from '../src/components/common/eventHistory.js';
import { recentCleared } from '../src/components/common/alertDetectionView.js';
import { getMockScenario } from '../src/mocks/scenarios.js';

const { devices, alerts: [fire] } = getMockScenario('fire');
const summary = ({ detection, ...row }) => row;
const cleared = {...fire, status:'CLEARED', cleared_at:'2026-12-02T04:09:00Z'};
const waitFor = async predicate => {
  const end = Date.now()+4000;
  while (!predicate()) { if (Date.now()>end) throw Error('Condition timed out'); await new Promise(r=>setTimeout(r,10)); }
};
function frame(value) {
  const data=Buffer.from(JSON.stringify(value));
  return data.length<126 ? Buffer.concat([Buffer.from([0x81,data.length]),data]) : Buffer.concat([Buffer.from([0x81,126,data.length>>8,data.length&255]),data]);
}
async function fixtureServer(t) {
  let rows=[], fail=false, mismatch=false, cors=true, peer;
  const calls=[];
  const origin='http://localhost:5173';
  const server=createServer((req,res)=>{
    const path=new URL(req.url,'http://localhost').pathname;
    calls.push(path);
    if(cors) res.setHeader('Access-Control-Allow-Origin',origin);
    res.setHeader('Content-Type','application/json');
    const reply=(data,status=200)=>{res.statusCode=status;res.end(JSON.stringify(data));};
    if(fail) return reply({detail:'fixture unavailable'},503);
    if(path==='/openapi.json') return reply({paths:Object.fromEntries(['/devices','/devices/{device_id}','/alerts','/alerts/{alert_id}','/monitoring/status'].map(x=>['/api/v1'+x,{get:{}}]))});
    if(path==='/api/v1/devices') return reply(devices);
    if(path==='/api/v1/devices/'+devices[0].device_id) return reply(mismatch?{...devices[0],device_id:'other'}:devices[0]);
    if(path==='/api/v1/alerts') return reply(rows.map(summary));
    if(path==='/api/v1/alerts/'+fire.alert_id && rows.length) return reply(mismatch?{...rows[0],alert_id:'other'}:rows[0]);
    if(path==='/api/v1/monitoring/status') return reply({devices:{total:1,online:1,offline:0,camera_errors:0},alerts:{total:rows.length,warn:rows.filter(x=>x.status==='WARN').length,cleared:rows.filter(x=>x.status==='CLEARED').length}});
    return reply({detail:'not found'},404);
  });
  server.on('upgrade',(req,socket)=>{
    if(req.url!=='/ws/alerts') {socket.end('HTTP/1.1 404 Not Found\r\n\r\n');return;}
    const accept=createHash('sha1').update(req.headers['sec-websocket-key']+'258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
    socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: '+accept+'\r\n\r\n');
    peer=socket; socket.on('error',()=>{}); socket.on('data',()=>{});
  });
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  t.after(()=>{peer?.destroy();server.closeAllConnections();return new Promise(r=>server.close(r));});
  const host='127.0.0.1:'+server.address().port;
  return {origin,calls,baseUrl:'http://'+host+'/api/v1',wsUrl:'ws://'+host+'/ws/alerts',
    setRows:x=>{rows=x;},setFail:x=>{fail=x;},setMismatch:x=>{mismatch=x;},setCors:x=>{cors=x;},send:x=>peer.write(frame(x))};
}

test('D-28/D-31 real local HTTP list/detail/404 and aggregate comparison',async t=>{
  const f=await fixtureServer(t); f.setRows([fire]);
  const client=new ApiClient({baseUrl:f.baseUrl,useMock:false}); const data=createMonitoringData(client);
  const ds=await data.getDevices(), as=await data.getAlerts();
  assert.deepEqual(await data.getDeviceDetail(ds[0].deviceId),ds[0]);
  const detail=await data.getAlertDetail(as[0].alertId);
  assert.equal(detail.detection.detectionId,as[0].detectionId); assert.equal(detail.status,'WARN');
  await assert.rejects(data.getDeviceDetail('absent'),{status:404}); await assert.rejects(data.getAlertDetail('absent'),{status:404});
  const aggregate=await data.getMonitoringStatus(), overview=await client.getOverview();
  assert.equal(aggregate.devices.total,overview.deviceCount); assert.equal(aggregate.devices.online,overview.onlineDeviceCount);
  assert.equal(aggregate.alerts.warn,overview.activeAlerts.length); assert.equal(aggregate.alerts.total,overview.recentAlerts.length);
  const response=await fetch(f.baseUrl+'/devices',{headers:{Origin:f.origin}});
  assert.equal(response.headers.get('access-control-allow-origin'),f.origin); await response.json();
  f.setMismatch(true); await assert.rejects(data.getDeviceDetail(ds[0].deviceId),{code:'DETAIL_ID_MISMATCH'}); await assert.rejects(data.getAlertDetail(as[0].alertId),{code:'DETAIL_ID_MISMATCH'});
});

test('D-29 real local WebSocket ALERT/CLEARED refresh shared store and page selectors',async t=>{
  const f=await fixtureServer(t);
  const data=createMonitoringData(new ApiClient({baseUrl:f.baseUrl,useMock:false}));
  const ws=new WebSocketClient(f.wsUrl); let state=createInitialState();
  const service=new MonitoringService(createSnapshotSource(data),ws,a=>{state=monitoringReducer(state,a);}); t.after(()=>service.dispose());
  await service.initialize(); await waitFor(()=>state.connectionState.status==='CONNECTED');
  assert.equal(selectActiveAlerts(state).length,0);
  f.setRows([fire]); f.send({type:'ALERT',data:{alert_id:fire.alert_id}});
  await waitFor(()=>state.connectionState.status==='CONNECTED'&&selectActiveAlerts(state).length===1);
  assert.equal(state.alerts.length,1); assert.equal(prepareEventHistory(state.alerts).rows[0].status,'WARN');
  const revision=eventDetailRevision(state.alerts[0],state.detailRecoveryRevision);
  f.setRows([cleared]); f.send({type:'CLEARED',data:{alert_id:fire.alert_id}});
  await waitFor(()=>state.connectionState.status==='CONNECTED'&&state.alerts[0]?.status==='CLEARED');
  assert.equal(selectActiveAlerts(state).length,0); assert.equal(recentCleared(state.alerts).length,1);
  assert.equal(prepareEventHistory(state.alerts).rows.length,1); assert.equal(eventRowView(state.alerts[0]).lifecycle,'CLEARED');
  assert.notEqual(eventDetailRevision(state.alerts[0],state.detailRecoveryRevision),revision);
  assert.equal((await data.getAlertDetail(fire.alert_id)).status,'CLEARED');
  // Late duplicate ALERT cannot resurrect the already cleared REST row.
  const count=f.calls.length; f.send({type:'ALERT',payload:{alertId:fire.alert_id}});
  await waitFor(()=>f.calls.length>=count+2&&state.connectionState.status==='CONNECTED'); assert.equal(selectActiveAlerts(state).length,0);
  // Server-supplied fake connection event cannot change the local connection state.
  f.send({type:'CONNECTION_LOST'}); await new Promise(r=>setTimeout(r,30)); assert.equal(state.connectionState.status,'CONNECTED');
  assert.ok(!f.calls.includes('/api/v1/monitoring/status'));
});

test('D-29 failed REST after WS event retains last warning and marks stale',async t=>{
  const f=await fixtureServer(t); f.setRows([fire]); let state=createInitialState();
  const ws=new WebSocketClient(f.wsUrl), data=createMonitoringData(new ApiClient({baseUrl:f.baseUrl,useMock:false}));
  const service=new MonitoringService(createSnapshotSource(data),ws,a=>{state=monitoringReducer(state,a);}); t.after(()=>service.dispose());
  await service.initialize(); await waitFor(()=>state.connectionState.status==='CONNECTED');
  f.setFail(true); f.send({type:'CLEARED',data:{alert_id:fire.alert_id}});
  await waitFor(()=>state.error&&!state.isLoading);
  assert.equal(selectActiveAlerts(state).length,1); assert.equal(state.connectionState.isStale,true);
  f.setFail(false); f.setRows([cleared]); assert.equal(await service.retryData(),true); assert.equal(selectActiveAlerts(state).length,0);
});

test('D-29 server envelope validation and invalid URL do not trigger reconnect',()=>{
  for(const x of [null,[],{type:'CONNECTION_RESTORED'},{type:'ALERT',data:{}},{type:'CLEARED',data:{alert_id:' '}},{type:'UNKNOWN',data:{alert_id:'a'}}]) assert.equal(isServerEvent(x),false);
  assert.equal(isServerEvent({type:'ALERT',data:{alert_id:'a'}}),true);
  assert.equal(isServerEvent({type:'CLEARED',payload:{alertId:'a'}}),true);
  const ws=new WebSocketClient('http://localhost:8000/ws/alerts');const events=[];ws.subscribe(e=>events.push(e.type));
  assert.equal(ws.connect(),false);assert.equal(ws.retryTimer,null);assert.equal(ws.reconnectNow(),false);assert.ok(events.every(e=>e==='CONNECTION_LOST'));ws.disconnect();
});


test('D-28/D-29/D-31 live diagnostic executes against local fixture',async t=>{
  const f=await fixtureServer(t); f.setRows([fire]);
  const {stdout}=await promisify(execFile)(process.execPath,['scripts/check-backend.mjs',f.origin],{cwd:new URL('..',import.meta.url),env:{...process.env,VITE_API_BASE_URL:f.baseUrl,VITE_WS_URL:f.wsUrl,VITE_USE_MOCK:'false'},timeout:15000});
  assert.match(stdout,/\[PASS\] WebSocket HTTP 101/);
  assert.match(stdout,/필수 실패: 0 확인 대기: 0/);
});


test('v4.1 diagnostic rejects missing CORS even when HTTP and WS succeed',async t=>{
  const f=await fixtureServer(t); f.setRows([fire]); f.setCors(false);
  await assert.rejects(promisify(execFile)(process.execPath,['scripts/check-backend.mjs',f.origin],{cwd:new URL('..',import.meta.url),env:{...process.env,VITE_API_BASE_URL:f.baseUrl,VITE_WS_URL:f.wsUrl,VITE_USE_MOCK:'false'},timeout:15000}),error=>{
    assert.equal(error.code,1); assert.match(error.stderr,/\[FAIL\] CORS GET \/devices/); assert.match(error.stdout,/\[PASS\] WebSocket HTTP 101/);return true;
  });
});

test('v4.1 diagnostic refuses to run while Mock mode is enabled',async()=>{
  await assert.rejects(promisify(execFile)(process.execPath,['scripts/check-backend.mjs'],{cwd:new URL('..',import.meta.url),env:{...process.env,VITE_API_BASE_URL:'http://127.0.0.1:1/api/v1',VITE_WS_URL:'ws://127.0.0.1:1/ws/alerts',VITE_USE_MOCK:'true'},timeout:3000}),error=>{
    assert.equal(error.code,1); assert.match(error.stderr,/VITE_USE_MOCK=false/);return true;
  });
});
