import axiosInstance from './axiosInstance';
import { ENDPOINTS } from './endpoints';

export const advisorApi = {
  getQueue: async (params) => axiosInstance.get(ENDPOINTS.ADVISOR.QUEUE, { params }),

  getQueueDetail: async (id) => axiosInstance.get(ENDPOINTS.ADVISOR.QUEUE_DETAIL(id)),

  createFromGateEntry: async (formData) => (
    axiosInstance.post(ENDPOINTS.ADVISOR.CREATE_FROM_GATE_ENTRY, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 60000,
    })
  ),

  lookupVehicle: async (vehicleNumber) => (
    axiosInstance.get(ENDPOINTS.ADVISOR.LOOKUP_VEHICLE, { params: { vehicleNumber } })
  ),

  getCrmBrands: async () => axiosInstance.get(ENDPOINTS.ADVISOR.CRM_BRANDS),
};
