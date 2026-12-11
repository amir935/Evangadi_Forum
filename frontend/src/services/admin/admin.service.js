import api from '../core/api.client.js';

/**
 * Admin console API (all routes answer 403 unless users.is_admin = 1).
 * `api` already has baseURL ".../api" and sends the JWT.
 */
const data = (response) => response.data.data;

export const checkAdmin = async () => data(await api.get('/admin/me'));

export const fetchOverview = async () => data(await api.get('/admin/overview'));

export const fetchUsers = async ({ search = '', filter = 'all', page = 1 } = {}) =>
    data(await api.get('/admin/users', { params: { search: search || undefined, filter, page } }));

export const setMentor = async (userId, isMentor) =>
    data(await api.patch(`/admin/users/${userId}/mentor`, { isMentor }));

export const fetchModeration = async ({ type = 'questions', page = 1 } = {}) =>
    data(await api.get('/admin/moderation', { params: { type, page } }));

export const removeQuestion = async (questionHash, reason) =>
    data(await api.delete(`/admin/questions/${questionHash}`, { data: { reason } }));

export const removeAnswer = async (answerId, reason) =>
    data(await api.delete(`/admin/answers/${answerId}`, { data: { reason } }));

export const fetchStuck = async () => data(await api.get('/admin/stuck'));

export const postDraftAsAnswer = async (questionHash, content) =>
    data(await api.post(`/admin/stuck/${questionHash}/answer`, { content }));

export const dismissStuck = async (questionHash) =>
    data(await api.post(`/admin/stuck/${questionHash}/dismiss`));

export const setStuckDetector = async (enabled) =>
    data(await api.patch('/admin/settings/stuck-detector', { enabled }));

export const fetchDocuments = async () => data(await api.get('/admin/documents'));

export const deleteDocument = async (documentId) =>
    data(await api.delete(`/admin/documents/${documentId}`));

export const fetchHealth = async () => data(await api.get('/admin/health'));
