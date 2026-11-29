import api from './index';

export const getMyTransactions = (params) => api.get('/api/transactions/me', { params });
export const getCampaignTransactions = (id, params) =>
  api.get(`/api/transactions/campaign/${id}`, { params });
export const getAllTransactionsAdmin = (params) => api.get('/api/transactions/admin/all', { params });
export const getReconciliation = () => api.get('/api/transactions/admin/reconciliation');
export const getAdminStats = () => api.get('/api/admin/stats');
export const getVoluntaryAdminStats = () => api.get('/api/admin/voluntary/stats');
