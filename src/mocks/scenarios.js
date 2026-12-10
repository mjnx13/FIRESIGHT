const device = {
  device_id: 'jetrover-01',
  device_name: '실습용 JetRover',
  status: 'ONLINE',
  last_seen: '2026-12-02T04:10:00Z',
  model_version: 'demo-v1',
  camera_status: 'OK',
  inference_fps: 15.5,
  cpu_usage: 42,
  memory_usage: 61.5,
  temperature: 52.3,
}

function alertDetail(type, triggeredAt) {
  return {
    alert_id: 'alert-' + type + '-01',
    device_id: device.device_id,
    detection_id: 'det-' + type + '-01',
    event_type: type,
    status: 'WARN',
    triggered_at: triggeredAt,
    cleared_at: null,
    acknowledged_at: null,
    detection: {
      detection_id: 'det-' + type + '-01',
      class_name: type,
      confidence: type === 'fire' ? 0.94 : 0.83,
      bbox: [0.15, 0.20, 0.45, 0.65],
      detected_at: triggeredAt,
    },
  }
}

const fire = alertDetail('fire', '2026-12-02T04:04:00Z')
const smoke = alertDetail('smoke', '2026-12-02T04:06:00Z')
const acknowledgedSmoke = { ...smoke, acknowledged_at: '2026-12-02T04:07:30.123456Z' }
const clearedFire = {
  ...fire,
  status: 'CLEARED',
  cleared_at: '2026-12-02T04:09:00Z',
  acknowledged_at: '2026-12-02T04:05:00Z',
}

// Store a single alert detail per id. The handler projects the list from these same rows.
const scenarios = {
  normal: { devices: [device], alerts: [clearedFire] },
  performance: { devices: [device], alerts: [] },
  'device-fault': { devices: [{...device, status:'ERROR'}], alerts: [] },
  'no-health': { devices: [{...device, status:'UNKNOWN', last_seen:null, camera_status:null, inference_fps:null, cpu_usage:null, memory_usage:null, temperature:null}], alerts: [] },
  fire: { devices: [device], alerts: [fire] },
  smoke: { devices: [device], alerts: [acknowledgedSmoke] },
  'device-error': {
    devices: [{ ...device, camera_status: 'ERROR', inference_fps: 0, temperature: null }],
    alerts: [],
  },
  offline: {
    devices: [{ ...device, status: 'OFFLINE', last_seen: '2026-12-02T04:05:00Z' }],
    alerts: [fire],
  },
  empty: { devices: [], alerts: [] },
}

export const SCENARIO_NAMES = Object.freeze(Object.keys(scenarios))

export function getMockScenario(name = 'normal') {
  if (!Object.hasOwn(scenarios, name)) throw new RangeError('Unknown Mock scenario: ' + name)
  return structuredClone(scenarios[name])
}
