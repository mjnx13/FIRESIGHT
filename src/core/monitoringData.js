import { apiClient } from './ApiClient.js'
import { toAcknowledgement, toAlertDetail, toAlertList, toDevice, toDeviceList } from '../models/monitoring.js'

// Screen-facing reads and writes use the same validated model with either HTTP or Mock.
export function createMonitoringData(client) {
  return {
    getOverview: () => client.getOverview(),
    getAlerts: filters => client.getAlerts(filters).then(toAlertList),
    getAlertDetail: id => client.getAlertDetail(id).then(toAlertDetail),
    getDevices: () => client.getDevices().then(toDeviceList),
    getDeviceDetail: id => client.getDeviceDetail(id).then(toDevice),
    acknowledgeAlert: id => client.acknowledgeAlert(id).then(toAcknowledgement),
    getSnapshot: async () => {
      const [devices, alerts] = await Promise.all([
        client.getDevices().then(toDeviceList),
        client.getAlerts().then(toAlertList),
      ]);

      return {
        devices,
        alerts,
      };
    },
    getMonitoringStatus: () =>
      client.getMonitoringStatus(),

    getStatistics: () =>
      client.getStatistics(),
  }
}

export const monitoringData = createMonitoringData(apiClient)
