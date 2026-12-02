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
  return value
}

function mapAlert(row) {
  return {
    alertId: row.alert_id,
    deviceId: row.device_id,
    detectionId: row.detection_id ?? null,
    eventType: row.event_type,
    status: row.status,
    triggeredAt: row.triggered_at,
    clearedAt: row.cleared_at,
    acknowledgedAt: row.acknowledged_at,
  }
}

function mapDevice(row) {
  return {
    deviceId: row.device_id,
    deviceName: row.device_name,
    status: row.status,
    lastSeen: row.last_seen,
    modelVersion: row.model_version,
    cameraStatus: row.camera_status,
    inferenceFps: row.inference_fps,
    cpuUsage: row.cpu_usage,
    memoryUsage: row.memory_usage,
    temperature: row.temperature,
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
      className: detection.class_name,
      confidence: detection.confidence,
      // The REST contract leaves the bbox representation and units open.
      bbox: structuredClone(detection.bbox),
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
