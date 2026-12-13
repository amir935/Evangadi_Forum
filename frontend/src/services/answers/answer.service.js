import { apiClient } from "../core/api.client.js";

/**
 * Post a new answer for a question.
 * @param {number} questionId - ID of the question being answered
 * @param {string} content - Markdown content of the answer (min 20 characters)
 */
export async function postAnswer(questionId, content) {
  try {
    // the AI checks the answer before it is saved, so allow a bit longer than 10 s
    const response = await apiClient.post(
      "/api/answers",
      { questionId, content },
      { timeout: 30000 },
    );
    return response.data.data;
  } catch (error) {
    const message =
      error.response?.data?.message ||
      error.response?.data?.msg ||
      "Failed to post answer. Please try again.";
    throw new Error(message);
  }
}

/**
 * Update an existing answer.
 * @param {number} answerId - ID of the answer being updated
 * @param {string} content - Updated answer content
 */
export async function updateAnswer(answerId, content) {
  try {
    const response = await apiClient.put(
      `/api/answers/${answerId}`,
      { content },
      { timeout: 30000 },
    );
    return response.data.data;
  } catch (error) {
    const message =
      error.response?.data?.message ||
      error.response?.data?.msg ||
      "Failed to update answer. Please try again.";
    throw new Error(message);
  }
}

/**
 * Delete an existing answer.
 * @param {number} answerId - ID of the answer being deleted
 */
export async function deleteAnswer(answerId) {
  try {
    const response = await apiClient.delete(`/api/answers/${answerId}`);
    return response.data.data;
  } catch (error) {
    const message =
      error.response?.data?.message ||
      error.response?.data?.msg ||
      "Failed to delete answer. Please try again.";
    throw new Error(message);
  }
}
