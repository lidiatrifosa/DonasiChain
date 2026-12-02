import api from './index';

export const getCampaigns = (params) => api.get('/api/campaigns', { params });
export const getCampaignById = (id) => api.get(`/api/campaigns/${id}`);
export const getMyCampaigns = () => api.get('/api/campaigns/mine');
export const getAllCampaignsAdmin = () => api.get('/api/campaigns/admin/all');
export const approveCampaign = (id, approved) => api.patch(`/api/campaigns/${id}/approve`, { approved });
export const updateCampaignStatus = (id, status, note) =>
  api.patch(`/api/campaigns/${id}/status`, { status, note });
export const createCampaign = (data) => api.post('/api/campaigns', data);
export const updateCampaign = (id, data) => api.put(`/api/campaigns/${id}`, data);
export const getAllCampaignsAdmin = (params) => api.get('/api/campaigns/admin/all', { params });
export const approveCampaign = (id, data) => api.patch(`/api/campaigns/${id}/approve`, data);
export const updateCampaignStatus = (id, data) => api.patch(`/api/campaigns/${id}/status`, data);
