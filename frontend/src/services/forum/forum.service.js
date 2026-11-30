import apiClient from '../core/api.client.js';

// ---------- questions ----------

/** GET /questions — optional keyword `search` and `mine` filter */
export const fetchQuestions = async ({ search, mine, limit } = {}) => {
    const { data } = await apiClient.get('/questions', {
        params: {
            ...(search ? { search } : {}),
            ...(mine ? { mine: true } : {}),
            ...(limit ? { limit } : {}),
        },
    });
    return data.questions;
};

/** GET /questions/search — AI similarity search */
export const semanticSearch = async (query, k = 20) => {
    const { data } = await apiClient.get('/questions/search', {

        params: { query, k, threshold: 0.6 },
    });
    return data.data;
};

/** GET /questions/:hash — question + answers */
export const fetchQuestion = async questionHash => {
    const { data } = await apiClient.get(`/questions/${questionHash}`);
    return { question: data.question, answers: data.answers };
};

/** GET /questions/:hash/similar */
export const fetchSimilarQuestions = async questionHash => {
    const { data } = await apiClient.get(`/questions/${questionHash}/similar`, { params: { limit: 5 } });
    return data.questions;
};

/** POST /questions */
export const createQuestion = async ({ title, body }) => {
    const { data } = await apiClient.post('/questions', { title, body });
    return data.question;
};

/** POST /questions/draft-coach */
export const requestDraftCoach = async ({ title, body }) => {
    const { data } = await apiClient.post('/questions/draft-coach', { title, body });
    return { feedback: data.feedback, source: data.source };
};

/** POST /questions/:hash/answer-fit */
export const requestAnswerFit = async (questionHash, answer) => {
    const { data } = await apiClient.post(`/questions/${questionHash}/answer-fit`, { answer });
    return { fit: data.fit, source: data.source };
};

// ---------- answers ----------

/** POST /answers */
export const createAnswer = async (questionHash, body) => {
    const { data } = await apiClient.post('/answers', { questionHash, body });
    return data.answer;
};

// ---------- admin moderation (admins only; the backend answers 403 for everyone else) ----------

/** DELETE /admin/questions/:hash  { reason } — the author is notified */
export const adminRemoveQuestion = async (questionHash, reason) => {
    await apiClient.delete(`/admin/questions/${questionHash}`, { data: { reason } });
};

/** DELETE /admin/answers/:id  { reason } — the author is notified */
export const adminRemoveAnswer = async (answerId, reason) => {
    await apiClient.delete(`/admin/answers/${answerId}`, { data: { reason } });
};

