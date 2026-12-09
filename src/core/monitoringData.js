
import { apiClient } from './ApiClient.js'

import {
  toAcknowledgement,
  toAlertDetail,
  toAlertList,
  toDevice,
  toDeviceList,
  toMonitoringStatus,
  toStatistics,
} from '../models/monitoring.js'

// Screen-facing reads and writes use the same
// validated model with either HTTP or Mock.

export function createMonitoringData(client) {
  return {
    // 종합 관제 요약 조회
    getOverview: () => {
      console.log("[TRACE A] monitoringData.getOverview 호출");
      return client.getOverview();
    },

    // 경보 목록 조회
    getAlerts: filters =>
      client.getAlerts(filters).then(toAlertList),

    // 경보 상세 조회
    getAlertDetail: id =>
      client.getAlertDetail(id).then(toAlertDetail),

    // 장치 목록 조회
    getDevices: () =>
      client.getDevices().then(toDeviceList),

    // 장치 상세 조회
    getDeviceDetail: id =>
      client.getDeviceDetail(id).then(toDevice),

    // 관리자 경보 확인
    acknowledgeAlert: id =>
      client.acknowledgeAlert(id).then(toAcknowledgement),

    // 종합 관제 상태 집계
    getMonitoringStatus: () =>
      client.getMonitoringStatus().then(toMonitoringStatus),

    // 경보 통계 조회
    getStatistics: () =>
      client.getStatistics().then(toStatistics),

    // MonitoringStore 초기화용 Snapshot
    getSnapshot: async () => {
      console.log("[TRACE C] monitoringData.getSnapshot 호출");

      const [devices, alerts] = await Promise.all([
        client.getDevices().then(toDeviceList),
        client.getAlerts().then(toAlertList),
      ])

      const performance = Object.fromEntries(
        devices.map(device => [
          device.deviceId,
          {
            deviceId: device.deviceId,
            inferenceFps: device.inferenceFps ?? null,
            cpuUsage: device.cpuUsage ?? null,
            memoryUsage: device.memoryUsage ?? null,
            temperature: device.temperature ?? null,
            lastSeen: device.lastSeen,
          },
        ])
      )

      return {
        devices,
        alerts,
        performance,
      }
    },
  }
}

export const monitoringData =
  createMonitoringData(apiClient)
