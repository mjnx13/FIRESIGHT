import { getMockScenario } from './scenarios.js'

const LOCAL_ORIGIN = 'http://mock.local'

function jsonError(status, detail, headers) {
  return Response.json({ detail }, { status, headers })
}

export function createMockHandler(scenario = 'normal', {
  baseUrl = '/api/v1',
  now = () => new Date().toISOString(),
} = {}) {
  const { devices, alerts } = getMockScenario(scenario)
  const root = new URL(baseUrl, LOCAL_ORIGIN).pathname.replace(/\/+$/, '') + '/'

  return async function handle(url, { method = 'GET', signal } = {}) {
    signal?.throwIfAborted()
    const path = new URL(url, LOCAL_ORIGIN).pathname
    if (!path.startsWith(root)) return jsonError(404, '경로를 찾을 수 없습니다.')
    const parts = path.slice(root.length).split('/')
    const [resource, encodedId, action] = parts
    if (resource !== 'devices' && resource !== 'alerts') return jsonError(404, '경로를 찾을 수 없습니다.')
    const ack = resource === 'alerts' && parts.length === 3 && action === 'ack'
    if (parts.length > 2 && !ack) return jsonError(404, '경로를 찾을 수 없습니다.')
    const allowedMethod = ack ? 'PATCH' : 'GET'
    if (method !== allowedMethod) return jsonError(405, '허용되지 않는 메서드입니다.', { Allow: allowedMethod })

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
