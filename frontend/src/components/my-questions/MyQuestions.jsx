import { useState } from "react";
import { apiClient } from "../../services/core/api.client";
import { useAsync } from "../../lib/useAsync.js";
import { MessageSquare, Plus, Pencil, Trash2 } from "lucide-react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { fetchQuestionsPage } from "../../services/forum/forum.service.js";
import Pagination from "../Pagination/Pagination.jsx";
import styles from "./MyQuestions.module.css";

const PAGE_SIZE = 10;

function MyQuestions() {
  const [params, setParams] = useSearchParams();
  const page = Math.max(1, Math.floor(Number(params.get("page"))) || 1);

  // Load one page of the current user's questions.
  // useAsync runs the request and tracks loading/error/data for us
  // (no setState inside our own useEffect).
  const myQuestions = useAsync(
    () => fetchQuestionsPage({ mine: true, page, limit: PAGE_SIZE }),
    `my-questions|${page}`,
  );
  const loading = myQuestions.status === "loading";
  const error =
    myQuestions.status === "error" ? "Failed to fetch questions." : null;
  const questions = myQuestions.data?.questions ?? [];
  const total = myQuestions.data?.total ?? 0;

  // Change only the list inside the page data (keeps total/page as they are)
  const setQuestions = (update) =>
    myQuestions.setData((prev) => ({ ...prev, questions: update(prev.questions) }));

  const setPage = (next) => {
    setParams(next > 1 ? { page: String(next) } : {});
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // Edit states
  const [editingHash, setEditingHash] = useState(null);
  const [editTitle, setEditTitle] = useState("");
  const [editContent, setEditContent] = useState("");
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState("");

  const navigate = useNavigate();

  // Start editing
  const handleEditClick = (q) => {
    setEditingHash(q.questionHash);
    setEditTitle(q.title);
    setEditContent(q.body);
    setActionError("");
  };

  // Save edited question
  const handleUpdate = async (e) => {
    e.preventDefault();

    if (!editTitle.trim() || !editContent.trim()) {
      setActionError("Title and content are required.");
      return;
    }

    try {
      setSaving(true);
      setActionError("");

      // the AI checks the edit before it is saved, so allow longer than 10 s
      await apiClient.put(
        `/api/questions/${editingHash}`,
        { title: editTitle, content: editContent },
        { timeout: 30000 },
      );

      // Show the saved text right away (no reload/flash of the whole list)
      setQuestions((previousQuestions) =>
        previousQuestions.map((q) =>
          q.questionHash === editingHash
            ? { ...q, title: editTitle, body: editContent, content: editContent }
            : q,
        ),
      );

      setEditingHash(null);
      setEditTitle("");
      setEditContent("");
    } catch (err) {
      console.error("Error updating question:", err);
      setActionError(
        err.response?.data?.msg ||
          err.response?.data?.message ||
          "Failed to update question.",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (questionHash) => {
    const confirmed = window.confirm(
      "Are you sure you want to delete this question? This action cannot be undone.",
    );

    if (!confirmed) return;

    try {
      setActionError("");

      await apiClient.delete(`/api/questions/${questionHash}`);

      // Remove the deleted question from the displayed list
      const leftOnPage = questions.length - 1;
      myQuestions.setData((prev) => ({
        ...prev,
        total: prev.total - 1,
        questions: prev.questions.filter((q) => q.questionHash !== questionHash),
      }));
      // Deleted the last one on this page → show the page before it
      if (leftOnPage === 0 && page > 1) setPage(page - 1);
    } catch (err) {
      console.error("Error deleting question:", err);

      setActionError(
        err.response?.data?.msg ||
          err.response?.data?.message ||
          "Failed to delete question.",
      );
    }
  };

  return (
    <div className={styles["my-questions-container"]}>
      <div className={styles["workspace-header"]}>
        <div className={styles["workspace-titles"]}>
          <span className={styles["workspace-tag"]}>YOUR WORKSPACE</span>
          <h1>Your topics</h1>
          <p>
            Only questions you created. Open one to read answers or add
            follow-ups.
          </p>
        </div>

        <button
          className={styles["new-question-btn"]}
          onClick={() => navigate("/questions/ask")}
        >
          <Plus size={16} />
          New question
        </button>
      </div>

      <div className={styles["questions-card-wrapper"]}>
        {loading && (
          <div className={styles["state-message"]}>
            Loading your questions...
          </div>
        )}

        {!loading && error && (
          <div className={styles["error-box"]} role="alert">
            {error}
          </div>
        )}

        {!loading && !error && total === 0 && (
          <div className={styles["empty-state-box"]}>
            <p>
              You have not asked any questions yet. Use Ask a Question in the
              sidebar to start.
            </p>
          </div>
        )}

        {!loading && !error && questions.length > 0 && (
          <div className={styles["questions-list"]}>
            {questions.map((q) => (
              <div key={q.questionHash} className={styles["question-row-card"]}>
                {editingHash === q.questionHash ? (
                  <form className={styles["edit-form"]} onSubmit={handleUpdate}>
                    <h3>Edit your question</h3>

                    <label>Title</label>
                    <input
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      maxLength={255}
                      required
                    />

                    <label>Content</label>
                    <textarea
                      value={editContent}
                      onChange={(e) => setEditContent(e.target.value)}
                      rows={5}
                      required
                    />

                    {actionError && (
                      <p className={styles["action-error"]}>{actionError}</p>
                    )}

                    <div className={styles["action-buttons"]}>
                      <button type="submit" disabled={saving}>
                        {saving ? "Saving..." : "Save changes"}
                      </button>

                      <button
                        type="button"
                        onClick={() => setEditingHash(null)}
                        disabled={saving}
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                ) : (
                  <>
                    <Link
                      to={`/questions/${q.questionHash}`}
                      className={styles["question-card-link"]}
                    >
                      <div className={styles["user-avatar-section"]}>
                        <div className={styles["avatar-circle"]}>
                          {q.author?.firstName?.[0]}
                          {q.author?.lastName?.[0]}
                        </div>
                      </div>

                      <div className={styles["question-content-section"]}>
                        <div className={styles["question-header-row"]}>
                          <h3>{q.title}</h3>
                          <span className={styles["yours-badge"]}>YOURS</span>
                        </div>

                        <p>{q.body}</p>

                        <div className={styles["question-footer-meta"]}>
                          <span className={styles["replies-count"]}>
                            <MessageSquare size={14} />
                            {q.answerCount || 0} replies
                          </span>

                          <span className={styles["time-ago"]}>
                            {q.createdAt
                              ? new Date(q.createdAt).toLocaleDateString()
                              : "Recently"}
                          </span>
                        </div>
                      </div>
                    </Link>

                    <div className={styles["action-buttons"]}>
                      <button type="button" onClick={() => handleEditClick(q)}>
                        <Pencil size={14} />
                        Edit
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDelete(q.questionHash)}
                      >
                        <Trash2 size={14} />
                        Delete
                      </button>
                    </div>
                  </>
                )}
              </div>
            ))}
          </div>
        )}

        {!loading && !error && (
          <Pagination
            page={page}
            pageSize={PAGE_SIZE}
            total={total}
            onPage={setPage}
          />
        )}
      </div>
    </div>
  );
}

export default MyQuestions;
