import apiClient from '../core/api.client.js';

// show the backend's own error message when there is one
const fail = (error, fallback) => {
    throw new Error(error.response?.data?.msg || error.response?.data?.message || fallback);
};

/** GET /rag/documents → list of my documents */
export const listDocuments = async () => {
    try {
        const { data } = await apiClient.get('/rag/documents');
        return data.data;
    } catch (error) { fail(error, 'Could not load documents.'); }
};

/** POST /rag/documents (multipart, field "file") */
export const uploadPdf = async file => {
    const form = new FormData();
    form.append('file', file);
    try {
        const { data } = await apiClient.post('/rag/documents', form, { timeout: 120000 });
        return data.data;
    } catch (error) { fail(error, 'Upload failed.'); }
};

/** DELETE /rag/documents/:id */
export const deleteDocument = async documentId => {
    try {
        await apiClient.delete(`/rag/documents/${documentId}`);
    } catch (error) { fail(error, 'Could not delete the document.'); }
};

/** GET /rag/documents/:id/search?query=&k= */
export const searchInDocument = async (documentId, query, k = 5) => {
    try {
        const { data } = await apiClient.get(`/rag/documents/${documentId}/search`, { params: { query, k } });
        return data.data;
    } catch (error) { fail(error, 'Search failed.'); }
};

/** POST /rag/documents/:id/query  body: { query } */
export const queryDocument = async (documentId, query) => {
    try {
        const { data } = await apiClient.post(`/rag/documents/${documentId}/query`, { query }, { timeout: 90000 });
        return data.data;
    } catch (error) { fail(error, 'Could not get an answer.'); }
};

/** GET /rag/documents/:id/file → object URL for the <iframe> preview */
export const fetchPdfObjectUrl = async documentId => {
    try {
        const { data } = await apiClient.get(`/rag/documents/${documentId}/file`, { responseType: 'blob', timeout: 60000 });
        return URL.createObjectURL(new Blob([data], { type: 'application/pdf' }));
    } catch (error) {
        throw new Error(error.response?.status === 404
            ? 'The PDF file for this document is not available.'
            : 'Could not load the PDF preview.');
    }
};