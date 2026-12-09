// D-21: Presentation freshness, not a replacement for Backend connectivity.
export const DEFAULT_HEARTBEAT_WARN_SECONDS = 30;
export function heartbeatWarnSeconds(value = (import.meta.env ?? {}).VITE_HEARTBEAT_WARN_SECONDS) {
  const n = Number(value);
  return Number.isFinite(n) && n >= 1 && n <= 86400 ? n : DEFAULT_HEARTBEAT_WARN_SECONDS;
}

// Backend contract specifies UTC. Reject ambiguous local times, invalid calendar dates and future values.
export function parseLastSeen(value) {
  if (typeof value !== 'string') return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d+)?(?:Z|\+00:00)$/.exec(value);
  if (!m) return null;
  const ms = Date.parse(value);
  if (!Number.isFinite(ms)) return null;
  const d = new Date(ms);
  const parts = [d.getUTCFullYear(), d.getUTCMonth()+1, d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds()];
  return parts.every((p,i)=>p===Number(m[i+1])) ? ms : null;
}
export function getHeartbeat(lastSeen, now = Date.now(), warnSeconds = heartbeatWarnSeconds()) {
  const seen = parseLastSeen(lastSeen);
  if (seen === null || !Number.isFinite(now)) return { kind:'unknown', elapsedSeconds:null };
  if (seen > now) return { kind:'future', elapsedSeconds:null };
  const elapsedSeconds = Math.floor((now-seen)/1000);
  return { kind: (now-seen)/1000 >= warnSeconds ? 'delayed' : 'current', elapsedSeconds };
}
export function formatElapsed(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '미확인';
  if (seconds < 60) return `${seconds}초 전`;
  if (seconds < 3600) return `${Math.floor(seconds/60)}분 ${seconds%60}초 전`;
  if (seconds < 86400) return `${Math.floor(seconds/3600)}시간 ${Math.floor(seconds%3600/60)}분 전`;
  return `${Math.floor(seconds/86400)}일 ${Math.floor(seconds%86400/3600)}시간 전`;
}
const badge = (code,label,tone) => ({ code,label,tone });
const reported = (value, lookup) => typeof value === 'string' && Object.hasOwn(lookup,value)
  ? lookup[value] : badge('UNKNOWN', value ? `미확인 (${value})` : '미확인','unknown');
export function getDeviceView(device, { stale = false, now = Date.now(), warnSeconds = heartbeatWarnSeconds() } = {}) {
  const heartbeat = getHeartbeat(device.lastSeen, now, warnSeconds);
  const connection = reported(device.status, {
    ONLINE:badge('ONLINE','온라인','normal'), OFFLINE:badge('OFFLINE','장치 오프라인','offline'), ERROR:badge('DEVICE_ERROR','장치 오류','device-error'),
  });
  const camera = reported(device.cameraStatus, { OK:badge('OK','정상 보고','normal'), ERROR:badge('CAMERA_ERROR','카메라 오류','camera-error') });
  const ai = reported(device.aiStatus, { RUNNING:badge('RUNNING','실행 중','normal'), ERROR:badge('AI_ERROR','AI 실행 오류','ai-error') });
  const lastReported = stale || heartbeat.kind !== 'current' || connection.code !== 'ONLINE';
  const issues = [];
  if (connection.code==='OFFLINE') issues.push({code:'OFFLINE', tone:'error', text:'Backend가 장치 오프라인을 보고했습니다.'});
  if (connection.code==='DEVICE_ERROR') issues.push({code:'DEVICE_ERROR', tone:'error', text:'Backend가 장치 오류를 보고했습니다.'});
  if (camera.code==='CAMERA_ERROR') issues.push({code:'CAMERA_ERROR', tone:'error', text:'카메라 오류가 보고되었습니다. 영상 입력 상태를 확인하세요.'});
  if (ai.code==='AI_ERROR') issues.push({code:'AI_ERROR', tone:'error', text:'AI 모델 실행 오류가 보고되었습니다.'});
  if (stale) issues.push({code:'STALE', tone:'warning', text:'서버 데이터 최신성 미확인 · 마지막 보고값을 표시합니다.'});
  if (heartbeat.kind==='delayed' && connection.code==='ONLINE') issues.push({code:'HEARTBEAT_DELAY', tone:'warning', text:`Heartbeat 수신 지연 (표시 기준 ${warnSeconds}초) · 현재 연결 미확인`});
  if (heartbeat.kind==='future') issues.push({code:'CLOCK_SKEW',tone:'warning',text:'마지막 통신 시각이 현재보다 미래입니다. 시계 동기화를 확인하세요.'});
  if (heartbeat.kind==='unknown') issues.push({code:'NO_HEARTBEAT',tone:'warning',text:'유효한 마지막 통신 시각을 수신하지 못했습니다.'});
  if (connection.code==='UNKNOWN') issues.push({code:'UNKNOWN_DEVICE',tone:'warning',text:'장치 연결 상태를 확인할 수 없습니다.'});
  if (camera.code==='UNKNOWN') issues.push({code:'UNKNOWN_CAMERA',tone:'warning',text:'카메라 상태 미확인'});
  if (ai.code==='UNKNOWN') issues.push({code:'UNKNOWN_AI',tone:'warning',text:'AI 실행 상태 미확인'});
  const issueBadges = issues.map(issue => {
    const config = {
      OFFLINE: ['장치 오프라인','offline'], DEVICE_ERROR: ['장치 오류','device-error'],
      CAMERA_ERROR: ['카메라 오류','camera-error'], AI_ERROR: ['AI 실행 오류','ai-error'],
      STALE: ['서버 데이터 최신성 미확인','warning'], HEARTBEAT_DELAY: ['Heartbeat 지연','warning'],
      CLOCK_SKEW: ['시각 불일치','warning'], NO_HEARTBEAT: ['상태 신호 미수신','unknown'],
      UNKNOWN_DEVICE: ['장치 상태 미확인','unknown'], UNKNOWN_CAMERA: ['카메라 미확인','unknown'],
      UNKNOWN_AI: ['AI 상태 미확인','unknown'],
    }[issue.code];
    return { ...issue, status: badge(issue.code, config[0], config[1]) };
  });
  return { heartbeat, connection, camera, ai, lastReported, issues: issueBadges, warnSeconds };
}
export function isDeviceConnectionKnown(device, now = Date.now(), warnSeconds = heartbeatWarnSeconds()) {
  // OFFLINE is an explicit server report; an old ONLINE report cannot count as current.
  return device.status === 'OFFLINE' || (device.status === 'ONLINE' && getHeartbeat(device.lastSeen,now,warnSeconds).kind === 'current');
}
export function performanceMetrics(device) {
  const finite = (v,min=-Infinity,max=Infinity) => typeof v==='number' && Number.isFinite(v) && v>=min && v<=max ? v : null;
  return [
    {key:'fps',label:'추론 FPS',value:finite(device.inferenceFps,0),unit:' FPS'},
    {key:'latency',label:'추론 지연 시간',value:finite(device.inferenceLatencyMs,0),unit:' ms'},
    {key:'cpu',label:'CPU 사용률',value:finite(device.cpuUsage,0,100),unit:'%'},
    {key:'memory',label:'메모리 사용률',value:finite(device.memoryUsage,0,100),unit:'%'},
    {key:'temperature',label:'장치 온도',value:finite(device.temperature),unit:'°C'},
  ];
}
