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

// A mock handler receives (url, fetchOptions) and returns a Response, like fetch.
export class ApiClient {
  constructor({
    baseUrl = env.VITE_API_BASE_URL || '/api/v1',
    timeoutMs = DEFAULT_TIMEOUT_MS,
    useMock = env.VITE_USE_MOCK === 'true',
    mockHandler = null,
  } = {}) {
    if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 2147483647) {
      throw new RangeError('timeoutMs must be a positive 32-bit integer.')
    }
    this.baseUrl = baseUrl.replace(/\/+$/, '')
    this.timeoutMs = timeoutMs
    this.useMock = useMock
    this.mockHandler = mockHandler
  }

  async request(path, { query = {} } = {}) {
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
        method: 'GET',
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
        const message = typeof detail === 'string' && detail ? detail : 'HTTP ' + response.status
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
      throw new ApiError('NETWORK_ERROR', 'API 서버와 통신할 수 없습니다.', { cause })
    } finally {
      clearTimeout(timer)
    }
  }

  getOverview() {
    return this.request('monitoring/status')
  }

  getDevices() {
    return this.request('devices')
  }

  getAlerts(filters = {}) {
    return this.request('alerts', { query: filters })
  }

  async getAlertDetail(alertId) {
    if (alertId == null || String(alertId).trim() === '') {
      throw new ApiError('INVALID_ARGUMENT', '경보 ID를 입력해 주세요.')
    }
    const id = String(alertId)
    if (id === '.' || id === '..') {
      throw new ApiError('INVALID_ARGUMENT', '유효하지 않은 경보 ID입니다.')
    }
    return this.request('alerts/' + encodeURIComponent(id))
  }
}

export const apiClient = new ApiClient()
export default apiClient