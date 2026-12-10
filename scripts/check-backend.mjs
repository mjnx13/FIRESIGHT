// Read-only live diagnostic. Run from project root with Node 22+.
import { request as httpRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { randomBytes, createHash } from 'node:crypto';
import { ApiClient } from '../src/core/ApiClient.js';
import { createMonitoringData } from '../src/core/monitoringData.js';

const origin = process.argv[2] || 'http://localhost:5173';
const base = process.env.VITE_API_BASE_URL;
const ws = process.env.VITE_WS_URL;
const timeout = 10000;
if (process.argv.includes('--help')) {
  console.log('node --env-file=.env --env-file=.env.local scripts/check-backend.mjs http://localhost:5173');
  process.exit(0);
}
if (process.env.VITE_USE_MOCK !== 'false' || !base || !ws) {
  console.error('실제 서버 검증에는 VITE_USE_MOCK=false 및 REST/WS 주소가 필요합니다. .env.local도 확인하세요.'); process.exit(1);
}
let apiUrl, socketUrl;
try {
  apiUrl = new URL(base); socketUrl = new URL(ws);
  if (!['http:','https:'].includes(apiUrl.protocol) || !['ws:','wss:'].includes(socketUrl.protocol) || new URL(origin).origin !== origin) throw Error('Invalid protocol or Origin');
} catch (error) { console.error('주소 설정 오류:',error.message); process.exit(1); }
const client = new ApiClient({baseUrl:base,useMock:false,timeoutMs:timeout});
const data = createMonitoringData(client);
let failures=0, pending=0;
const check = async (label, fn, required=true) => {
  try { const value=await fn(); console.log('[PASS]',label); return value; }
  catch(error) { console.error(required?'[FAIL]':'[PENDING]',label,'—',error.message, error.status??''); if(required) failures++; else pending++; return undefined; }
};
const root = base.replace(/\/+$/, '');
const fetchJson = async url => {
  const response=await fetch(url,{headers:{Origin:origin,Accept:'application/json'},signal:AbortSignal.timeout(timeout),redirect:'error'});
  if(!response.ok) throw Error('HTTP '+response.status);
  const allowed=response.headers.get('access-control-allow-origin');
  if(allowed!==origin && allowed!=='*') throw Error('Access-Control-Allow-Origin='+String(allowed));
  return response.json();
};
function handshake() {
  return new Promise((resolve,reject)=>{
    const key=randomBytes(16).toString('base64');
    const expected=createHash('sha1').update(key+'258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
    const url=new URL(socketUrl); url.protocol=socketUrl.protocol==='wss:'?'https:':'http:';
    const req=(url.protocol==='https:'?httpsRequest:httpRequest)(url,{headers:{Origin:origin,Connection:'Upgrade',Upgrade:'websocket','Sec-WebSocket-Version':'13','Sec-WebSocket-Key':key}});
    req.setTimeout(timeout,()=>req.destroy(new Error('WebSocket handshake timeout')));
    req.on('upgrade',(res,socket)=>{socket.destroy();if(res.statusCode===101&&res.headers['sec-websocket-accept']===expected&&res.headers.upgrade?.toLowerCase()==='websocket')resolve();else reject(Error('Invalid WebSocket upgrade'));});
    req.on('response',res=>{res.resume();reject(Error('HTTP '+res.statusCode));}); req.on('error',reject); req.end();
  });
}
console.log('REST:',base,'WS:',ws,'Origin:',origin);
const spec = await check('OpenAPI GET /openapi.json (문서 노출 여부)',async()=>{
  const r=await fetch(new URL('/openapi.json',apiUrl),{signal:AbortSignal.timeout(timeout)}); if(!r.ok)throw Error('HTTP '+r.status);const j=await r.json(); if(!j.paths)throw Error('paths missing');return j;
},false);
if(spec){
  const prefix=apiUrl.pathname.replace(/\/+$/,'');
  const normalized=p=>p.replace(/\{[^}]+\}/g,'{}');
  for(const [method,path,required] of [['get','/devices',true],['get','/devices/{}',true],['get','/alerts',true],['get','/alerts/{}',true],['get','/monitoring/status',false]]){
    await check('OpenAPI '+method.toUpperCase()+' '+prefix+path,()=>{if(!Object.entries(spec.paths).some(([p,v])=>normalized(p)===prefix+path&&v[method]))throw Error('문서에서 경로를 찾을 수 없음');},required);
  }
}
const devices=await check('GET /devices 및 스키마',()=>data.getDevices());
const alerts=await check('GET /alerts 및 스키마',()=>data.getAlerts());
for(const path of ['/devices','/alerts']) await check('CORS GET '+path,()=>fetchJson(root+path));
if(devices?.length){const id=devices[0].deviceId;await check('GET /devices/{id} 및 ID 일치',()=>data.getDeviceDetail(id));await check('CORS 장치 상세',()=>fetchJson(root+'/devices/'+encodeURIComponent(id)));}
else if(devices){pending++;console.log('[PENDING] 장치 상세 — 등록 장치 없음');}
if(alerts?.length){
  const row=alerts[0], id=row.alertId;
  const detail=await check('GET /alerts/{id} 및 탐지 상세',()=>data.getAlertDetail(id));
  if(detail){
    await check('경보 목록/상세 detection_id 비교',()=>{
      if(detail.detectionId!==row.detectionId) throw Error('목록/상세 조회 시점 또는 detection_id 계약 확인 필요');
      if(detail.detection && detail.detection.detectionId!==detail.detectionId) throw Error('상세 내부 detection_id 관계 확인 필요');
    },false);
  }
  await check('CORS 경보 상세',()=>fetchJson(root+'/alerts/'+encodeURIComponent(id)));
}
else if(alerts){pending++;console.log('[PENDING] 경보 상세 — 저장된 경보 없음');}
for(const [label,read] of [['장치',id=>data.getDeviceDetail(id)],['경보',id=>data.getAlertDetail(id)]]) await check(label+' 미존재 ID → 404',async()=>{try{await read('probe-not-found-'+randomBytes(8).toString('hex'));}catch(e){if(e.status===404)return;throw e;}throw Error('Expected HTTP 404');});
const aggregate=await check('선택 API GET /monitoring/status 및 스키마',()=>data.getMonitoringStatus(),false);
if(aggregate){
  await check('선택 API CORS',()=>fetchJson(root+'/monitoring/status'),false);
  if(devices&&alerts){
    const local=[devices.length,devices.filter(d=>d.status==='ONLINE').length,alerts.length,alerts.filter(a=>a.status==='WARN').length];
    const remote=[aggregate.devices.total,aggregate.devices.online,aggregate.alerts.total,aggregate.alerts.warn];
    console.log('목록 집계 [등록, 온라인, 조회 경보, 활성]:',local,'서버 집계:',remote);
    if(local.some((v,i)=>v!==remote[i])){pending++;console.log('[PENDING] 집계 차이 — 페이지네이션/조회 시점/범위를 C와 확인');}
  }
}
await check('WebSocket HTTP 101 + 요청 Origin',handshake);
console.log(`필수 실패: ${failures} 확인 대기: ${pending}`);
console.log('별도 필수 검증: 실제 브라우저 CORS/WS 연결, 역할 C의 테스트 ALERT/CLEARED 발생 및 화면 확인. 이 스크립트는 서버 데이터를 변경하지 않습니다.');
process.exitCode=failures?1:pending?2:0;
