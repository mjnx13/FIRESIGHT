export const UI_STATE = Object.freeze({
  NORMAL: 'NORMAL',
  SUSPECTED: 'SUSPECTED',
  WARN: 'WARN',
  CLEARED: 'CLEARED',
  ACKNOWLEDGED: 'ACKNOWLEDGED',
  OFFLINE: 'OFFLINE',
  DEVICE_ERROR: 'DEVICE_ERROR',
})

export const UI_STATE_LABEL = Object.freeze({
  NORMAL: '정상 감시',
  SUSPECTED: '화염·연기 의심',
  WARN: '경보 발생',
  CLEARED: '경보 해제',
  ACKNOWLEDGED: '관리자 확인',
  OFFLINE: '장치 오프라인',
  DEVICE_ERROR: '장치 오류',
})

// Inputs refer to the same device. An acknowledgement never clears an alert.
// suspected is a presentation input until the detection stream is agreed with C.
export function getUiStates({ device = null, alert = null, suspected = false } = {}) {
  const states = []
  if (alert) {
    states.push(alert.status)
    if (alert.acknowledgedAt != null) states.push(UI_STATE.ACKNOWLEDGED)
  }

  if (device?.status === 'OFFLINE') states.push(UI_STATE.OFFLINE)
  if (device?.cameraStatus === 'ERROR' || device?.status === 'ERROR') {
    states.push(UI_STATE.DEVICE_ERROR)
  }

  if (states.length === 0 && device?.status === 'ONLINE' && device.lastSeen && device.cameraStatus === 'OK') {
    states.push(suspected ? UI_STATE.SUSPECTED : UI_STATE.NORMAL)
  }
  return states
}
