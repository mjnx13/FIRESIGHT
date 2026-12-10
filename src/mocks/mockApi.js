import { getMockScenario } from './scenarios.js'

const LOCAL_ORIGIN = 'http://mock.local'

function jsonError(status, detail, headers) {
  return Response.json({ detail }, { status, headers })
}

// 종합 관제 상태 집계
function buildMonitoringStatus(devices, alerts) {
  return {
    devices: {
      total: devices.length,

      online: devices.filter(
        device => device.status === 'ONLINE'
      ).length,

      offline: devices.filter(
        device => device.status === 'OFFLINE'
      ).length,

      camera_errors: devices.filter(
        device => device.camera_status === 'ERROR'
      ).length,
    },

    alerts: {
      total: alerts.length,

      warn: alerts.filter(
        alert => alert.status === 'WARN'
      ).length,

      cleared: alerts.filter(
        alert => alert.status === 'CLEARED'
      ).length,
    },
  }
}

// 경보 통계 집계
function buildStatistics(alerts) {
  const byType = {
    fire: 0,
    smoke: 0,
  }

  for (const alert of alerts) {
    const type = alert.event_type

    byType[type] = (byType[type] ?? 0) + 1
  }

  const acknowledged = alerts.filter(
    alert => alert.acknowledged_at != null
  ).length

  return {
    total: alerts.length,
    by_type: byType,
    acknowledged,
    unacknowledged: alerts.length - acknowledged,
  }
}

export function createMockHandler(scenario = 'normal', {
  baseUrl = '/api/v1',
  now = () => new Date().toISOString(),
  clock = () => Date.now(),
} = {}) {
  const { devices, alerts } = getMockScenario(scenario)
  // D-21: initial simulated report relative to session start; subsequent reads retain it.
  const startedAt = clock()
  for (const device of devices) {
    if (device.last_seen != null) device.last_seen = new Date(startedAt - (device.status === 'OFFLINE' ? 120000 : 2000)).toISOString()
  }
  const root = new URL(baseUrl, LOCAL_ORIGIN).pathname.replace(/\/+$/, '') + '/'

  // Explicit MOCK-only sequence, updated every 5 seconds, never generated for Backend mode.
  function updateSimulatedPerformance() {
    if (scenario !== 'performance') return;
    const bucket = Math.max(0, Math.floor((clock()-startedAt)/5000));
    const phase = bucket % 6;
    for (const device of devices) Object.assign(device, {
      last_seen: new Date(startedAt+bucket*5000).toISOString(),
      inference_fps: [15.5, 16, 14.8, 15.2, 16.4, 15.1][phase],
      cpu_usage: [42, 48, 56, 51, 45, 43][phase],
      memory_usage: [61.5, 62, 63, 64, 62, 61][phase],
      temperature: [52.3, 53, 54.1, 54.7, 53.8, 52.8][phase],
    });
  }
  return async function handle(url, { method = 'GET', signal } = {}) {
    signal?.throwIfAborted()
    const path = new URL(url, LOCAL_ORIGIN).pathname
    if (!path.startsWith(root)) return jsonError(404, '경로를 찾을 수 없습니다.')
    
    const parts = path.slice(root.length).split('/')
    const [resource, encodedId, action] = parts

    // 종합 관제 상태 조회
    // GET /api/v1/monitoring/status
    if (
      resource === 'monitoring' &&
      parts.length === 2 &&
      encodedId === 'status'
    ) {
      if (method !== 'GET') {
        return jsonError(
          405,
          '허용되지 않는 메서드입니다.',
          { Allow: 'GET' }
        )
      }

      return Response.json(
        buildMonitoringStatus(devices, alerts)
      )
    }

    // 경보 통계 조회
    // GET /api/v1/statistics
    if (
      resource === 'statistics' &&
      parts.length === 1
    ) {
      if (method !== 'GET') {
        return jsonError(
          405,
          '허용되지 않는 메서드입니다.',
          { Allow: 'GET' }
        )
      }

      return Response.json(
        buildStatistics(alerts)
      )
    }

    // 기존 devices 및 alerts 리소스 검증
    if (
      resource !== 'devices' &&
      resource !== 'alerts'
    ) {
      return jsonError(
        404,
        '경로를 찾을 수 없습니다.'
      )
    }

    const ack = resource === 'alerts' && parts.length === 3 && action === 'ack'
    if (parts.length > 2 && !ack) return jsonError(404, '경로를 찾을 수 없습니다.')
    const allowedMethod = ack ? 'PATCH' : 'GET'
    if (method !== allowedMethod) return jsonError(405, '허용되지 않는 메서드입니다.', { Allow: allowedMethod })

    if (resource === 'devices') updateSimulatedPerformance();
    if (parts.length === 1) {
      if (resource === 'devices') return Response.json(devices)
      // List rows omit detection; a detail includes it even when the value is null.
      return Response.json(alerts.map(({ detection: _detection, ...summary }) => summary))
    }
    let id
    try {
      id = decodeURIComponent(encodedId)
    } catch {
      return jsonError(422, [{ loc: ['path', 'id'], msg: '올바른 ID가 필요합니다.' }])
    }
    if (resource === 'devices') {
      const found = devices.find(item => item.device_id === id)
      return found ? Response.json(found) : jsonError(404, '장치를 찾을 수 없습니다.')
    }
    const found = alerts.find(item => item.alert_id === id)
    if (!found) return jsonError(404, '경보를 찾을 수 없습니다.')
    if (ack) {
      found.acknowledged_at ??= now()
      return Response.json({
        alert_id: found.alert_id,
        status: found.status,
        acknowledged_at: found.acknowledged_at,
      })
    }
    return Response.json(found)
  }
}
