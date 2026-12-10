import { createMockHandler } from '../mocks/mockApi.js'
import { toAlertList, toDeviceList } from '../models/monitoring.js'

const env = import.meta.env ?? {}
const DEFAULT_TIMEOUT_MS = 10000

export class ApiError extends Error {
  constructor(code, message, { status = null, data = null, cause } = {}) {
    super(message, { cause })
    this.name = 'ApiError'
    this.code = code
    this.status = status
    this.data = data
  }
}

function encodeId(value, label) {
  const id = String(value ?? '')
  if (!id.trim() || id === '.' || id === '..') {
    throw new ApiError('INVALID_ARGUMENT', '유효한 ' + label + ' ID를 입력해 주세요.')
  }
  return encodeURIComponent(id)
}

// Keep raw REST responses for monitoringData, but never accept another entity's detail.
function requireDetailId(data, field, expected) {
  if (!data || data[field] !== String(expected)) {
    throw new ApiError('DETAIL_ID_MISMATCH',
      '요청한 ID와 상세 응답 ID가 일치하지 않습니다. (' + field + ')', { data })
  }
  return data
}

// A UTC ISO string sorts chronologically after removing the offset/trailing fractional zeros.
// Keep microseconds from the backend instead of truncating them to Date milliseconds.
function utcKey(value) {
  return value.replace(/(?:Z|\+00:00)$/, '').replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '')
}

// A mock handler receives (url, fetchOptions) and returns a Response, like fetch.
export class ApiClient {
  constructor({
    baseUrl = env.VITE_API_BASE_URL || '/api/v1',
    timeoutMs = DEFAULT_TIMEOUT_MS,
    useMock = env.VITE_USE_MOCK === 'true',
    mockScenario = env.VITE_MOCK_SCENARIO || 'normal',
    mockHandler = useMock ? createMockHandler(mockScenario, { baseUrl }) : null,
  } = {}) {
    if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 2147483647) {
      throw new RangeError('timeoutMs must be a positive 32-bit integer.')
    }
    this.baseUrl = baseUrl.replace(/\/+$/, '')
    this.timeoutMs = timeoutMs
    this.useMock = useMock
    this.mockHandler = mockHandler
  }

  async request(path, { query = {}, method = 'GET' } = {}) {
    const params = new URLSearchParams()
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null && value !== '') {
        params.set(key, String(value))
      }
    }
    const search = params.toString()
    const url = this.baseUrl + '/' + path.replace(/^\/+/, '') + (search ? '?' + search : '')
    if (this.useMock && typeof this.mockHandler !== 'function') {
      throw new ApiError('MOCK_NOT_CONFIGURED', 'Mock 모드에 응답 처리기가 등록되지 않았습니다.')
    }
    const transport = this.useMock ? this.mockHandler : globalThis.fetch
    const controller = new AbortController()
    let timer
    const deadline = new Promise((_, reject) => {
      timer = setTimeout(() => {
        reject(new ApiError('TIMEOUT', 'API 요청 시간이 초과되었습니다.'))
        controller.abort()
      }, this.timeoutMs)
    })
    const readResponse = async () => {
      const response = await transport(url, {
        method,
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      })
      const body = await response.text()
      let data = null
      if (body.trim()) {
        try {
          data = JSON.parse(body)
        } catch (cause) {
          if (response.ok) {
            throw new ApiError('INVALID_JSON', 'API 응답을 JSON으로 읽을 수 없습니다.', {
              status: response.status, cause,
            })
          }
          data = body
        }
      } else if (response.ok && response.status !== 204 && response.status !== 205) {
        throw new ApiError('INVALID_JSON', 'JSON 응답 본문이 비어 있습니다.', { status: response.status })
      }
      if (!response.ok) {
        const detail = data?.error?.message ?? data?.detail
        const text = Array.isArray(detail)
          ? detail.map(item => item?.msg).filter(msg => typeof msg === 'string').join('\n')
          : detail
        const message = typeof text === 'string' && text ? text : 'HTTP ' + response.status
        throw new ApiError('HTTP_ERROR', message, { status: response.status, data })
      }
      return data
    }
    try {
      // Keep the deadline active through body reading, including for offline mocks.
      return await Promise.race([readResponse(), deadline])
    } catch (cause) {
      if (cause instanceof ApiError) throw cause
      if (this.useMock) {
        throw new ApiError('MOCK_ERROR', 'Mock 응답 처리에 실패했습니다.', { cause })
      }
      throw new ApiError('NETWORK_ERROR', 'API 서버와 통신할 수 없습니다. 서버 주소·네트워크·브라우저 CORS 설정을 확인해 주세요.', { cause })
    } finally {
      clearTimeout(timer)
    }
  }

  async getOverview() {
    const [devices, alerts] = await Promise.all([
      this.getDevices().then(toDeviceList),
      this.getAlerts().then(toAlertList),
    ])
    const recentAlerts = alerts.toSorted((a, b) => {
      const left = utcKey(a.triggeredAt)
      const right = utcKey(b.triggeredAt)
      if (left === right) return a.alertId.localeCompare(b.alertId)
      return left < right ? 1 : -1
    })
    return {
      deviceCount: devices.length,
      onlineDeviceCount: devices.filter(device => device.status === 'ONLINE').length,
      activeAlerts: recentAlerts.filter(alert => alert.status === 'WARN'),
      recentAlerts,
    }
  }

  getDevices() {
    return this.request('devices')
  }

  async getDeviceDetail(deviceId) {
    const data = await this.request('devices/' + encodeId(deviceId, '장치'))
    return requireDetailId(data, 'device_id', deviceId)
  }

  getAlerts(filters = {}) {
    return this.request('alerts', { query: filters })
  }

  async getAlertDetail(alertId) {
    const data = await this.request('alerts/' + encodeId(alertId, '경보'))
    return requireDetailId(data, 'alert_id', alertId)
  }

  async acknowledgeAlert(alertId) {
    return this.request('alerts/' + encodeId(alertId, '경보') + '/ack', { method: 'PATCH' })
  }

  getMonitoringStatus() {
   return this.request("monitoring/status");
  }

  getStatistics() {
    return this.request("statistics");
  }
}

export const apiClient = new ApiClient()
export default apiClient
