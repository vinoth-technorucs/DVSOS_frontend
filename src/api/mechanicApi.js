import axiosInstance from './axiosInstance';
import { ENDPOINTS } from './endpoints';

export const getMechanicsDropdownApi = (params = {}) =>
  axiosInstance.get(ENDPOINTS.MECHANICS.DROPDOWN, { params });

export const getAdminMechanicsApi = (params = {}) =>
  axiosInstance.get(ENDPOINTS.MECHANICS.ADMIN_LIST, { params });

export const getAdminMechanicApi = (id, params = {}) =>
  axiosInstance.get(ENDPOINTS.MECHANICS.ADMIN_DETAIL(id), { params });

export const createAdminMechanicApi = (data) =>
  axiosInstance.post(ENDPOINTS.MECHANICS.ADMIN_CREATE, data);

export const updateAdminMechanicApi = (id, data) =>
  axiosInstance.put(ENDPOINTS.MECHANICS.ADMIN_UPDATE(id), data);

export const updateAdminMechanicStatusApi = (id, data) =>
  axiosInstance.patch(ENDPOINTS.MECHANICS.ADMIN_STATUS(id), data);

export const deleteAdminMechanicApi = (id) =>
  axiosInstance.delete(ENDPOINTS.MECHANICS.ADMIN_DELETE(id));

export const bulkDeleteAdminMechanicsApi = (ids) =>
  axiosInstance.post(ENDPOINTS.MECHANICS.ADMIN_BULK_DELETE, { ids });

export const importAdminMechanicsApi = (file) => {
  const formData = new FormData();
  formData.append('file', file);
  return axiosInstance.post(ENDPOINTS.MECHANICS.ADMIN_IMPORT, formData, {
    headers: { 'Content-Type': 'multipart/form-data' }
  });
};

export const exportAdminMechanicsApi = (params = {}) =>
  axiosInstance.get(ENDPOINTS.MECHANICS.ADMIN_EXPORT, {
    params,
    responseType: 'blob'
  });

export const exportAdminMechanicsTemplateApi = () =>
  axiosInstance.get(ENDPOINTS.MECHANICS.ADMIN_EXPORT_TEMPLATE, {
    responseType: 'blob'
  });
