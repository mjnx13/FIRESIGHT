import test from 'node:test'
import assert from 'node:assert/strict'
import fixture from './fixtures/monitoring.json' with { type: 'json' }
import { ApiClient } from '../src/core/ApiClient.js'
import { createMonitoringData } from '../src/core/monitoringData.js'
import { createMockHandler } from '../src/mocks/mockApi.js'
import { getMockScenario, SCENARIO_NAMES } from '../src/mocks/scenarios.js'
import { toAcknowledgement, toAlertDetail, toAlertList, toDevice, validateRest } from '../src/models/monitoring.js'
import { getUiStates, UI_STATE, UI_STATE_LABEL } from '../src/models/uiState.js'

test('the published UI vocabulary has exactly seven display states', () => {
  assert.deepEqual(Object.values(UI_STATE), ['NORMAL', 'SUSPECTED', 'WARN', 'CLEARED', 'ACKNOWLEDGED', 'OFFLINE', 'DEVICE_ERROR'])
  assert.deepEqual(Object.keys(UI_STATE_LABEL).sort(), Object.keys(UI_STATE).sort())
  assert.deepEqual(SCENARIO_NAMES.toSorted(), Object.keys(fixture.expectedScenarios).sort())
})

for (const [scenario, expected] of Object.entries(fixture.expectedScenarios)) {
  test('Mock → ApiClient → validated screen models: ' + scenario, async t => {
    const network = t.mock.method(globalThis, 'fetch', () => { throw new Error('Unexpected live request') })
    const api = new ApiClient({ useMock: true, mockScenario: scenario })
    const data = createMonitoringData(api)
    const devices = await data.getDevices()
    const alerts = await data.getAlerts()
    const overview = await data.getOverview()
    assert.equal(devices.length, expected.devices)
    assert.equal(alerts.length, expected.alerts)
    assert.equal(overview.deviceCount, expected.devices)
    assert.equal(overview.onlineDeviceCount, expected.online)
    assert.equal(overview.activeAlerts.length, expected.active)
    assert.deepEqual(getUiStates({ device: devices[0] }), expected.deviceStates)
    for (const device of devices) {
      assert.deepEqual(await data.getDeviceDetail(device.deviceId), device)
    }
    for (const alert of alerts) {
      const { detection, ...summary } = await data.getAlertDetail(alert.alertId)
      assert.deepEqual(summary, alert)
      assert.equal(detection.className, alert.eventType)
      assert.ok(devices.some(device => device.deviceId === alert.deviceId))
      assert.deepEqual(getUiStates({ alert }), expected.alertStates)
      if (expected.eventType) assert.equal(alert.eventType, expected.eventType)
    }
    assert.equal(network.mock.callCount(), 0)
  })
}

test('source examples preserve UTC microseconds, zero, explicit null, and future camera/status codes', () => {
  const [alert] = toAlertList(fixture.alertList)
  assert.equal(alert.acknowledgedAt, '2026-12-02T01:57:31.328889Z')
  assert.equal(alert.clearedAt, null)
  assert.equal(alert.triggeredAt, fixture.alertList[0].triggered_at)
  assert.deepEqual(getUiStates({ alert }), ['WARN', 'ACKNOWLEDGED'])
  const device = toDevice(fixture.device)
  assert.equal(device.inferenceFps, 0)
  assert.equal(device.modelVersion, null)
  assert.deepEqual(getUiStates({ device }), ['DEVICE_ERROR'])
  const noHealth = toDevice(fixture.noHealth)
  assert.equal(noHealth.inferenceFps, null)
  assert.equal(noHealth.lastSeen, null)
  assert.deepEqual(getUiStates({ device: noHealth }), [])
  const future = toDevice({ ...fixture.device, status: 'MAINTENANCE', camera_status: 'STARTING' })
  assert.equal(future.cameraStatus, 'STARTING')
  assert.deepEqual(getUiStates({ device: future }), [])
  assert.equal(toAcknowledgement(fixture.ack).acknowledgedAt, alert.acknowledgedAt)
})

test('missing detection and optional detection_id map to null; REST bbox keeps its original shape', () => {
  assert.equal(toAlertDetail(fixture.unlinkedDetail).detection, null)
  assert.equal(toAlertDetail(fixture.unlinkedDetail).detectionId, null)
  assert.equal(toAlertDetail({ ...fixture.unlinkedDetail, detection_id: null }).detectionId, null)
  const original = structuredClone(fixture.linkedDetail)
  original.detection.bbox = { x_min: 1, y_min: 2, x_max: 7, y_max: 9 }
  original.extra_backend_field = 'future'
  const model = toAlertDetail(original)
  assert.deepEqual(model.detection.bbox, original.detection.bbox)
  model.detection.bbox.x_min = 99
  assert.equal(original.detection.bbox.x_min, 1)
  assert.equal(model.detection.detectedAt, original.detection.detected_at)
})

const invalidCases = [
  ['wrapped list', 'AlertList', fixture.badAlertWrapper, '/'],
  ['missing device field', 'Device', Object.fromEntries(Object.entries(fixture.device).filter(([k]) => k !== 'device_id')), '/device_id'],
  ['numeric string', 'Device', { ...fixture.device, inference_fps: '0' }, '/inference_fps'],
  ['unknown alert type', 'AlertList', [{ ...fixture.alertList[0], event_type: 'ember' }], '/0/event_type'],
  ['invalid calendar date', 'Device', { ...fixture.device, last_seen: '2026-02-30T00:00:00Z' }, '/last_seen'],
  ['non-UTC timestamp', 'Device', { ...fixture.device, last_seen: '2026-12-02T00:00:00+09:00' }, '/last_seen'],
  ['cleared without time', 'Alert', { ...fixture.alertList[0], status: 'CLEARED' }, '/cleared_at'],
  ['WARN with cleared time', 'Alert', { ...fixture.alertList[0], cleared_at: fixture.ack.acknowledged_at }, '/cleared_at'],
  ['UI-only lifecycle', 'Alert', { ...fixture.alertList[0], status: 'ACKNOWLEDGED' }, '/status'],
  ['missing detection in detail', 'AlertDetail', fixture.alertList[0], '/detection'],
]
for (const [description, model, body, path] of invalidCases) {
  test('schema rejects ' + description, () => {
    assert.throws(() => validateRest(model, body), e =>
      e.code === 'INVALID_DATA' && e.model === model && e.issues.some(issue => issue.path === path))
  })
}

test('suspected preview is local and an offline device keeps its active alert', async () => {
  const input = fixture.suspectedPreview
  const preview = createMonitoringData(new ApiClient({ useMock: true, mockScenario: input.scenario }))
  const [device] = await preview.getDevices()
  assert.deepEqual(getUiStates({ device, suspected: input.suspected }), input.expected)
  const offline = createMonitoringData(new ApiClient({ useMock: true, mockScenario: 'offline' }))
  const [offlineDevice] = await offline.getDevices()
  const [alert] = await offline.getAlerts()
  assert.deepEqual(getUiStates({ device: offlineDevice, alert }), ['WARN', 'OFFLINE'])
})

test('repeated and concurrent ACK retain the first time across list and detail; instances are isolated', async () => {
  let calls = 0
  const handler = createMockHandler('fire', { now: () => {
    calls += 1
    return '2026-12-02T05:00:00.000Z'
  } })
  const first = createMonitoringData(new ApiClient({ useMock: true, mockHandler: handler }))
  const second = createMonitoringData(new ApiClient({ useMock: true, mockScenario: 'fire' }))
  const { alertId: id } = (await first.getAlerts())[0]
  const [a, b] = await Promise.all([first.acknowledgeAlert(id), first.acknowledgeAlert(id)])
  assert.deepEqual(b, a)
  assert.equal(a.status, 'WARN')
  assert.equal(calls, 1)
  assert.equal((await first.getAlerts())[0].acknowledgedAt, a.acknowledgedAt)
  assert.equal((await first.getAlertDetail(id)).acknowledgedAt, a.acknowledgedAt)
  assert.equal((await second.getAlertDetail(id)).acknowledgedAt, null)
  const historical = createMonitoringData(new ApiClient({ useMock: true }))
  const [cleared] = await historical.getAlerts()
  assert.equal((await historical.acknowledgeAlert(cleared.alertId)).status, 'CLEARED')
  assert.deepEqual(await historical.getAlerts(), [cleared])
})

test('bodyless PATCH, encoded ids, and raw methods work through the live transport branch', async t => {
  const calls = []
  const fetch = t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push({ url, options })
    if (options.method === 'PATCH') return Response.json(fixture.ack)
    return Response.json(fixture.alertList)
  })
  const client = new ApiClient({ useMock: false, baseUrl: 'https://test.invalid/api/v1/' })
  const data = createMonitoringData(client)
  assert.deepEqual(await client.getAlerts(), fixture.alertList)
  assert.deepEqual(await data.acknowledgeAlert('a b'), toAcknowledgement(fixture.ack))
  assert.equal(fetch.mock.callCount(), 2)
  assert.equal(calls[1].url, 'https://test.invalid/api/v1/alerts/a%20b/ack')
  assert.equal(calls[1].options.method, 'PATCH')
  assert.equal(calls[1].options.body, undefined)
})

test('HTTP, JSON parsing, schema validation, timeout and server connectivity failures stay distinguishable', async t => {
  const clientFor = handler => new ApiClient({ useMock: true, mockHandler: handler })
  const missing = new ApiClient({ useMock: true, mockScenario: 'empty' })
  for (const read of [missing.getAlertDetail('missing'), missing.getDeviceDetail('missing'), missing.acknowledgeAlert('missing')]) {
    await assert.rejects(read, { code: 'HTTP_ERROR', status: 404 })
  }
  const invalid = clientFor(() => Response.json(fixture.validationError, { status: 422 }))
  await assert.rejects(invalid.getAlerts(), {
    code: 'HTTP_ERROR', status: 422, message: fixture.validationError.detail.map(e => e.msg).join('\n'),
  })
  await assert.rejects(clientFor(() => new Response('<html>')).getDevices(), { code: 'INVALID_JSON' })
  await assert.rejects(createMonitoringData(clientFor(() => Response.json({ devices: [] }))).getDevices(), { code: 'INVALID_DATA' })
  const timeout = new ApiClient({ useMock: true, timeoutMs: 10, mockHandler: () => new Promise(() => {}) })
  await assert.rejects(timeout.getDevices(), { code: 'TIMEOUT' })
  t.mock.method(globalThis, 'fetch', () => { throw new TypeError('fetch failed') })
  await assert.rejects(new ApiClient({ useMock: false }).getDevices(), { code: 'NETWORK_ERROR' })
})

test('Mock resolves the configured API prefix and rejects unrelated routes/methods', async () => {
  const handler = createMockHandler('empty', { baseUrl: 'https://local.test/backend/api/v1/' })
  assert.deepEqual(await (await handler('/backend/api/v1/alerts?page=1')).json(), [])
  assert.equal((await handler('/backend/api/v11/alerts')).status, 404)
  assert.equal((await handler('/backend/api/v1/monitoring/status')).status, 404)
  assert.equal((await handler('/backend/api/v1/alerts/x/ack')).status, 405)
  assert.equal((await handler('/backend/api/v1/alerts/%zz')).status, 422)
  assert.throws(() => getMockScenario('missing'), RangeError)
})

test('overview composes confirmed lists and sorts equal-millisecond timestamps with fractional precision', async () => {
  const times = ['2026-12-02T05:10:00.123001Z', '2026-12-02T05:10:00.123009+00:00', '2026-12-02T05:10:00Z']
  const rows = times.map((time, i) => ({ ...fixture.alertList[0], alert_id: 'a' + i, triggered_at: time }))
  const paths = []
  const client = new ApiClient({ useMock: true, mockHandler: url => {
    paths.push(url)
    return Response.json(url.endsWith('/devices') ? [fixture.device] : rows)
  } })
  const overview = await client.getOverview()
  assert.deepEqual(paths.sort(), ['/api/v1/alerts', '/api/v1/devices'])
  assert.deepEqual(overview.recentAlerts.map(a => a.alertId), ['a1','a0','a2'])
})
