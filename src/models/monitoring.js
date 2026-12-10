import Ajv2020 from 'ajv/dist/2020.js'
import addFormats from 'ajv-formats'
import schema from './rest.schema.json' with { type: 'json' }

const validator = new Ajv2020({ allErrors: true, coerceTypes: false })
addFormats(validator)
validator.addSchema(schema)

export class ModelValidationError extends Error {
  constructor(model, errors) {
    const issues = errors.map(({ instancePath, keyword, params, message }) => ({
      path: keyword === 'required' ? instancePath + '/' + params.missingProperty : instancePath || '/',
      message,
    }))
    super(model + ' 응답 형식 오류 (' + issues[0].path + '): ' + issues[0].message)
    this.name = 'ModelValidationError'
    this.code = 'INVALID_DATA'
    this.model = model
    this.issues = issues
  }
}

// Validate JSON before renaming fields. Never coerce measurements or invent missing values.
export function validateRest(model, value) {
  const check = validator.getSchema(schema.$id + '#/$defs/' + model)
  if (!check) throw new TypeError('Unknown REST schema: ' + model)
  if (!check(value)) throw new ModelValidationError(model, check.errors)
  // JSON Schema validates shape and range; compare opposite corners separately.
  // REST coordinates are normalized xyxy, not legacy pixel/object coordinates.
  const detection = model === 'AlertDetail' ? value.detection
    : ['Detection', 'DetectionInput'].includes(model) ? value : null
  if (detection !== null) {
    const [left, top, right, bottom] = detection.bbox
    if (right < left || bottom < top) {
      throw new ModelValidationError(model, [{
        instancePath: model === 'AlertDetail' ? '/detection/bbox' : '/bbox',
        keyword: 'bboxOrder',
        message: '좌표 순서는 left ≤ right, top ≤ bottom 이어야 합니다.',
      }])
    }
  }
  return value
}

function mapAlert(row) {
  return {
    alertId: row.alert_id,
    deviceId: row.device_id,
    detectionId: row.detection_id,
    eventType: row.event_type,
    status: row.status,

    triggeredAt: row.triggered_at,

    // Backend에서 변환한 한국 시간
    triggeredAtDisplay: row.triggered_at_display ?? null,

    clearedAt: row.cleared_at ?? null,
    acknowledgedAt: row.acknowledged_at ?? null,
  }
}

function mapDevice(row) {
  return {
    deviceId: row.device_id,
    deviceName: row.device_name,
    status: row.status,
    lastSeen: row.last_seen,
    modelVersion: row.model_version,
    cameraStatus: row.camera_status ?? null,
    inferenceFps: row.inference_fps ?? null,
    cpuUsage: row.cpu_usage ?? null,
    memoryUsage: row.memory_usage ?? null,
    temperature: row.temperature ?? null,
  }
}

export function toAlertList(value) {
  return validateRest('AlertList', value).map(mapAlert)
}

export function toAlertDetail(value) {
  const row = validateRest('AlertDetail', value)
  const detection = row.detection

  return {
    ...mapAlert(row),

    detection: detection === null ? null : {
      detectionId: detection.detection_id,
      className: detection.class_name,
      confidence: detection.confidence,

      // Normalized [left, top, right, bottom]
      bbox: [...detection.bbox],

      detectedAt: detection.detected_at,
    },
  }
}

export function toDeviceList(value) {
  return validateRest('DeviceList', value).map(mapDevice)
}

export function toDevice(value) {
  return mapDevice(validateRest('Device', value))
}

export function toAcknowledgement(value) {
  const row = validateRest('Acknowledgement', value)
  return {
    alertId: row.alert_id,
    status: row.status,
    acknowledgedAt: row.acknowledged_at,
  }
}

export function toMonitoringStatus(value) {
  const row = validateRest('MonitoringStatus', value)

  return {
    devices: {
      total: row.devices.total,
      online: row.devices.online,
      offline: row.devices.offline,
      cameraErrors: row.devices.camera_errors,
    },
    alerts: {
      total: row.alerts.total,
      warn: row.alerts.warn,
      cleared: row.alerts.cleared,
    },
  }
}

export function toStatistics(value) {
  const row = validateRest('AlertStatistics', value)

  return {
    total: row.total,
    byType: { ...row.by_type },
    acknowledged: row.acknowledged,
    unacknowledged: row.unacknowledged,
  }
}
