import { apiClient } from "../core/api.client.js";

export async function createQuestion({ title, content }) {
  try {
    // the AI checks the post before it is saved, so allow a bit longer than 10 s
    const response = await apiClient.post(
      "/api/questions",
      { title, content },
      { timeout: 30000 },
    );
    return response.data.data;
  } catch (error) {
    const message =
      error.response?.data?.msg ||
      error.response?.data?.message ||
      (error.code === "ECONNABORTED"
        ? "The request timed out. Please try again."
        : "Unable to post your question. Please try again.");
    throw new Error(message);
  }
}

export async function generateQuestionDraftCoach({ title, content }) {
  try {
    const response = await apiClient.post(
      "/api/questions/draft-coach",
      { title, content },
      { timeout: 60000 }, // AI can be slow → wait up to 60 s (default is 10 s)
    );
    return response.data.data;
  } catch (error) {
    const message =
      error.response?.data?.message ||
      error.response?.data?.msg ||
      "Unable to get AI feedback. Please try again.";
    throw new Error(message);
  }
}

export async function getSingleQuestion(questionHash) {
  try {
    const response = await apiClient.get(`/api/questions/${questionHash}`);
    return response.data;
  } catch (error) {
    const message =
      error.response?.data?.message ||
      error.response?.data?.msg ||
      "Failed to load question details.";
    throw new Error(message);
  }
}

export async function assessAnswerFit(questionHash, answerText) {
  try {
    const response = await apiClient.post(
      `/api/questions/${questionHash}/answer-fit`,
      {
        answerText,
      },
    );
    return response.data.data;
  } catch (error) {
    const message =
      error.response?.data?.message ||
      error.response?.data?.msg ||
      "Failed to assess answer fit.";
    throw new Error(message);
  }
}

export async function getSimilarQuestions(questionHash) {
  try {
    const response = await apiClient.get(
      `/api/questions/${questionHash}/similar`,
    );
    return response.data.data || [];
  } catch {
    return [];
  }
}


export async function findSimilarDrafts(text, { signal } = {}) {
  try {
    const response = await apiClient.get("/api/questions/search", {
      params: { query: text, k: 3, threshold: 0.7 },
      signal
    });

    return response.data.data || []
  } catch {
    // A failed duplicate check must never block posting: show no matches.
    return [];
  }
}
