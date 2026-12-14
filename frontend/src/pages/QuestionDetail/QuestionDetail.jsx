import { useEffect, useState, useRef } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import ReactMarkdown from "react-markdown";
import {
  ArrowLeft,
  Share2,
  MessageSquare,
  Sparkles,
  Link2,
  Check,
  Pencil,
  Trash2,
  Save,
  X,
  Bot,
} from "lucide-react";
import { useAuth } from "../../contexts/useAuth.js";
import Avatar from "../../components/Avatar/Avatar.jsx";
import {
  getSingleQuestion,
  assessAnswerFit,
  getSimilarQuestions,
} from "../../services/questions/question.service.js";
import {
  postAnswer,
  updateAnswer,
  deleteAnswer,
} from "../../services/answers/answer.service.js";
import { formatDate } from "../../lib/format.js";
import styles from "./QuestionDetail.module.css";

// If nobody from the community answers within 2 minutes, the AI posts a first
// answer. While a question has no answer at all, the page keeps checking (up to
// 4 minutes: the 2-minute wait + time for the AI to write) and shows it.
const AI_WAIT_MS = 4 * 60 * 1000;
const AI_POLL_MS = 4000;

export default function QuestionDetail() {
  const { questionHash } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [question, setQuestion] = useState(null);
  const [answers, setAnswers] = useState([]);
  const [similarQuestions, setSimilarQuestions] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [pageError, setPageError] = useState("");


  const [aiDraft, setAiDraft] = useState(null);
  // true while we wait for the AI answer of a just-posted question
  const [aiPending, setAiPending] = useState(false);

  // Answer submission state
  const [answerText, setAnswerText] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");

  // Edit and delete answer state
  const [editingAnswerId, setEditingAnswerId] = useState(null);
  const [editAnswerText, setEditAnswerText] = useState("");
  const [isUpdatingAnswer, setIsUpdatingAnswer] = useState(false);
  const [deletingAnswerId, setDeletingAnswerId] = useState(null);
  const [answerActionError, setAnswerActionError] = useState("");

  // AI Fit state
  const [fitResult, setFitResult] = useState(null);
  const [isCheckingFit, setIsCheckingFit] = useState(false);

  // Share state
  const [copied, setCopied] = useState(false);

  const textareaRef = useRef(null);

  // Fetch question and answers
  useEffect(() => {
    let isMounted = true;

    async function loadData() {
      setIsLoading(true);
      setPageError("");
      setFitResult(null);

      setSubmitError("");

      try {
        const data = await getSingleQuestion(questionHash);
        if (!isMounted) return;

        setQuestion(data.question);
        setAnswers(data.answers || []);
        setAiDraft(data.aiDraft || null);
        setAiPending(!data.aiDraft && (data.answers || []).length === 0);

        // Load similar questions for sidebar
        try {
          const similar = await getSimilarQuestions(questionHash);
          if (isMounted) {
            setSimilarQuestions(similar || []);
          }
        } catch {
          // Non-critical, continue without similar questions
        }
      } catch (err) {
        if (!isMounted) return;
        setPageError(err.message || "Failed to load question details.");
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    }

    if (questionHash) {
      loadData();
    }

    return () => {
      isMounted = false;
    };
  }, [questionHash]);

  // Ask the server again every few seconds until the AI answer is ready
  useEffect(() => {
    if (!aiPending || !question) return undefined;

    const stopAt = Date.now() + AI_WAIT_MS; // keep checking up to 4 min from now
    const timer = setInterval(async () => {
      if (Date.now() > stopAt) {
        setAiPending(false); // give up quietly; the stuck detector retries later
        return;
      }
      try {
        const data = await getSingleQuestion(questionHash);
        if (data.aiDraft) {
          setAiDraft(data.aiDraft);
          setAiPending(false);
        }
      } catch {
        // ignore one failed check; the next tick tries again
      }
    }, AI_POLL_MS);

    return () => clearInterval(timer);
  }, [aiPending, question, questionHash]);

  // Share URL to clipboard
  const handleShare = async () => {
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(window.location.href);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }
    } catch {
      // Fallback
    }
  };

  // Helper to format markdown text in textarea
  const handleInsertMarkdown = (type) => {
    const el = textareaRef.current;
    if (!el) return;

    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = answerText.slice(start, end);

    let before = answerText.slice(0, start);
    let after = answerText.slice(end);
    let replacement = "";
    let cursorOffset = 0;

    switch (type) {
      case "bold":
        replacement = `**${selected || "bold text"}**`;
        cursorOffset = selected ? replacement.length : 2;
        break;
      case "italic":
        replacement = `*${selected || "italic text"}*`;
        cursorOffset = selected ? replacement.length : 1;
        break;
      case "code":
        if (selected.includes("\n")) {
          replacement = `\n\`\`\`javascript\n${selected || "// code here"}\n\`\`\`\n`;
        } else {
          replacement = `\`${selected || "code"}\``;
        }
        cursorOffset = selected ? replacement.length : 1;
        break;
      case "link":
        replacement = `[${selected || "link text"}](url)`;
        cursorOffset = selected ? replacement.length : 1;
        break;
      default:
        return;
    }

    setAnswerText(before + replacement + after);
    setTimeout(() => {
      el.focus();
      el.setSelectionRange(start + cursorOffset, start + cursorOffset);
    }, 0);
  };

  // Check draft fit with AI
  const handleCheckFit = async () => {
    const text = answerText.trim();
    if (text.length < 20 || isCheckingFit) return;

    setIsCheckingFit(true);
    setSubmitError("");

    try {
      const result = await assessAnswerFit(questionHash, text);
      setFitResult(result);
    } catch (err) {
      setSubmitError(err.message || "Failed to check answer fit.");
    } finally {
      setIsCheckingFit(false);
    }
  };

  // Post answer
  const handleSubmitAnswer = async (e) => {
    e.preventDefault();
    const text = answerText.trim();
    if (text.length < 20 || isSubmitting) return;

    setIsSubmitting(true);
    setSubmitError("");

    try {
      const newAnswer = await postAnswer(question.id, text);
      setAnswers((prev) => [...prev, newAnswer]);
      setAiPending(false); // a person answered → the AI won't, so stop waiting
      setQuestion((prev) => ({
        ...prev,
        answerCount: (prev.answerCount || 0) + 1,
      }));
      setAnswerText("");
      setFitResult(null);
    } catch (err) {
      setSubmitError(err.message || "Failed to post answer. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Start editing an answer
  const handleEditAnswer = (answer) => {
    setEditingAnswerId(answer.id);
    setEditAnswerText(answer.content);
    setAnswerActionError("");
  };

  // Cancel editing
  const handleCancelEdit = () => {
    setEditingAnswerId(null);
    setEditAnswerText("");
    setAnswerActionError("");
  };

  // Save the updated answer
  const handleUpdateAnswer = async (e, answerId) => {
    e.preventDefault();

    const text = editAnswerText.trim();

    if (text.length < 20 || isUpdatingAnswer) return;

    setIsUpdatingAnswer(true);
    setAnswerActionError("");

    try {
      const updatedAnswer = await updateAnswer(answerId, text);

      setAnswers((prev) =>
        prev.map((answer) =>
          Number(answer.id) === Number(answerId) ? updatedAnswer : answer,
        ),
      );

      setEditingAnswerId(null);
      setEditAnswerText("");
    } catch (err) {
      setAnswerActionError(
        err.message || "Failed to update answer. Please try again.",
      );
    } finally {
      setIsUpdatingAnswer(false);
    }
  };

  // Delete an answer
  const handleDeleteAnswer = async (answerId) => {
    const confirmed = window.confirm(
      "Are you sure you want to delete this answer?",
    );

    if (!confirmed || deletingAnswerId !== null) return;

    setDeletingAnswerId(answerId);
    setAnswerActionError("");

    try {
      await deleteAnswer(answerId);

      setAnswers((prev) =>
        prev.filter((answer) => Number(answer.id) !== Number(answerId)),
      );

      setQuestion((prev) => ({
        ...prev,
        answerCount: Math.max(0, (prev.answerCount || 0) - 1),
      }));
    } catch (err) {
      setAnswerActionError(
        err.message || "Failed to delete answer. Please try again.",
      );
    } finally {
      setDeletingAnswerId(null);
    }
  };

  // Loading state
  if (isLoading) {
    return (
      <div className={styles.stateContainer}>
        <p className={styles.loadingText}>Loading question details...</p>
      </div>
    );
  }

  // Error state
  if (pageError || !question) {
    return (
      <div className={styles.stateContainer}>
        <p className={styles.errorText}>
          {pageError || "Failed to load question details."}
        </p>
        <button
          className={styles.returnBtn}
          type="button"
          onClick={() => navigate("/dashboard")}
        >
          Return to Dashboard
        </button>
      </div>
    );
  }

  const isOwner = user?.id === question.author?.id;
  const canCheckFit = answerText.trim().length >= 20 && !isCheckingFit;
  const canSubmit = answerText.trim().length >= 20 && !isSubmitting;

  return (
    <div className={styles.page}>
      {/* Top back navigation */}
      <button
        type="button"
        className={styles.backLink}
        onClick={() => navigate("/dashboard")}
      >
        <ArrowLeft size={16} />
        Back to feed
      </button>

      <div className={styles.layoutGrid}>
        {/* Main Column */}
        <div className={styles.mainColumn}>
          {/* Question Card */}
          <article className={styles.questionCard}>
            <header className={styles.authorRow}>
              <Avatar person={question.author} size={42} />
              <div className={styles.authorInfo}>
                <span className={styles.authorName}>
                  {question.author?.firstName} {question.author?.lastName}
                </span>
                <span className={styles.postedDate}>
                  Posted {formatDate(question.createdAt)}
                </span>
              </div>
            </header>

            <h1 className={styles.questionTitle}>{question.title}</h1>

            <div className={styles.markdownBody}>
              <ReactMarkdown>{question.content || question.body}</ReactMarkdown>
            </div>

            <hr className={styles.questionDivider} />

            <footer className={styles.questionFooter}>
              <button
                type="button"
                className={styles.actionBtn}
                onClick={handleShare}
                aria-label="Share question link"
              >
                {copied ? (
                  <Check size={14} color="#16a34a" />
                ) : (
                  <Share2 size={14} />
                )}
                {copied ? "Link copied!" : "Share"}
              </button>

              <div className={styles.actionPill}>
                <MessageSquare size={14} />
                <span>
                  {answers.length} {answers.length === 1 ? "Answer" : "Answers"}
                </span>
              </div>
            </footer>
          </article>

          {/* Community Answers */}
          <section className={styles.answersSection}>
            <h2 className={styles.sectionHeader}>
              Community Answers ({answers.length})
            </h2>

            {answers.length === 0 ? (
              <div className={styles.emptyAnswers}>
                <div className={styles.emptyIcon}>
                  <MessageSquare size={32} />
                </div>
                <h3 className={styles.emptyTitle}>Be the first to help!</h3>
                <p className={styles.emptyText}>
                  This question is waiting for an expert like you. Share your
                  knowledge and earn reputation points.
                </p>
              </div>
            ) : (
              answers.map((answer) => (
                <article key={answer.id} className={styles.answerCard}>
                  <header className={styles.authorRow}>
                    <Avatar person={answer.author} size={38} />

                    <div className={styles.authorInfo}>
                      <span className={styles.authorName}>
                        {answer.author?.firstName} {answer.author?.lastName}
                      </span>

                      <span className={styles.postedDate}>
                        {formatDate(answer.createdAt)}
                      </span>
                    </div>
                  </header>

                  {answerActionError && editingAnswerId === answer.id && (
                    <div className={styles.submitError} role="alert">
                      {answerActionError}
                    </div>
                  )}

                  {editingAnswerId === answer.id ? (
                    <form
                      onSubmit={(e) => handleUpdateAnswer(e, answer.id)}
                      className={styles.editAnswerForm}
                    >
                      <textarea
                        className={styles.editAnswerTextarea}
                        value={editAnswerText}
                        onChange={(e) => setEditAnswerText(e.target.value)}
                        rows={6}
                        required
                      />

                      <div className={styles.answerEditActions}>
                        <button
                          type="submit"
                          className={styles.answerSaveBtn}
                          disabled={
                            editAnswerText.trim().length < 20 ||
                            isUpdatingAnswer
                          }
                        >
                          <Save size={14} />
                          {isUpdatingAnswer ? "Saving..." : "Save"}
                        </button>

                        <button
                          type="button"
                          className={styles.answerCancelBtn}
                          onClick={handleCancelEdit}
                          disabled={isUpdatingAnswer}
                        >
                          <X size={14} />
                          Cancel
                        </button>
                      </div>
                    </form>
                  ) : (
                    <>
                      <div className={styles.markdownBody}>
                        <ReactMarkdown>{answer.content}</ReactMarkdown>
                      </div>

                      {user?.id != null &&
                        answer.author?.id != null &&
                        Number(user.id) === Number(answer.author.id) && (
                          <div className={styles.answerActions}>
                            <button
                              type="button"
                              className={styles.answerEditBtn}
                              onClick={() => handleEditAnswer(answer)}
                            >
                              <Pencil size={14} />
                              Edit
                            </button>

                            <button
                              type="button"
                              className={styles.answerDeleteBtn}
                              onClick={() => handleDeleteAnswer(answer.id)}
                              disabled={deletingAnswerId !== null}
                            >
                              <Trash2 size={14} />
                              {deletingAnswerId === answer.id
                                ? "Deleting..."
                                : "Delete"}
                            </button>
                          </div>
                        )}
                    </>
                  )}
                </article>
              ))
            )}
          </section>

          {!aiDraft && aiPending && (
            <article className={styles.aiDraftCard} aria-label="AI answer loading" aria-busy="true">
              <header className={styles.aiDraftHeader}>
                <Bot size={18} aria-hidden="true" />
                <strong>AI answer</strong>
              </header>
              <p className={styles.aiDraftNote}>
                No answer yet. If nobody from the community answers within 2
                minutes, the AI will post a first answer here.
              </p>
            </article>
          )}

          {aiDraft && (
            <article className={styles.aiDraftCard} aria-label="AI draft answer">
              <header className={styles.aiDraftHeader}>
                <Bot size={18} aria-hidden="true" />
                <strong>AI answer</strong>
                <span className={styles.aiDraftBadge}>Not reviewed by a mentor</span>
              </header>
              <p className={styles.aiDraftNote}>
                Written automatically by AI because nobody answered within 2 minutes. It
                may be wrong, so check it before relying on it.
              </p>
              <div className={styles.aiDraftBody}>
                <ReactMarkdown>{aiDraft.content}</ReactMarkdown>
              </div>
            </article>
          )}

          {/* Contribute an Answer */}
          {isOwner ? (
            <div className={styles.ownNotice}>
              <p>
                You posted this question. Classmates and mentors will contribute
                answers here.
              </p>
            </div>
          ) : (
            <section className={styles.formCard}>
              <h2 className={styles.formTitle}>Contribute an answer</h2>

              {submitError && (
                <div className={styles.submitError} role="alert">
                  {submitError}
                </div>
              )}

              <form onSubmit={handleSubmitAnswer}>
                <div className={styles.editorContainer}>
                  <div className={styles.editorToolbar}>
                    <div className={styles.toolbarActions}>
                      <button
                        type="button"
                        className={styles.toolBtn}
                        onClick={() => handleInsertMarkdown("bold")}
                        title="Bold"
                        aria-label="Bold"
                      >
                        B
                      </button>

                      <button
                        type="button"
                        className={styles.toolBtn}
                        onClick={() => handleInsertMarkdown("italic")}
                        title="Italic"
                        aria-label="Italic"
                        style={{ fontStyle: "italic" }}
                      >
                        I
                      </button>

                      <button
                        type="button"
                        className={styles.toolBtn}
                        onClick={() => handleInsertMarkdown("code")}
                        title="Code section"
                        aria-label="Code section"
                      >
                        {"</>"}
                      </button>

                      <button
                        type="button"
                        className={styles.toolBtn}
                        onClick={() => handleInsertMarkdown("link")}
                        title="Insert link"
                        aria-label="Insert link"
                      >
                        <Link2 size={14} />
                      </button>
                    </div>

                    <span className={styles.charCount}>
                      {answerText.length} characters
                    </span>
                  </div>

                  <textarea
                    ref={textareaRef}
                    className={styles.textarea}
                    value={answerText}
                    onChange={(e) => {
                      setAnswerText(e.target.value);
                      if (fitResult) setFitResult(null);
                    }}
                    placeholder="Type your answer here... You can use Markdown to format your code!"
                    rows={8}
                    required
                  />
                </div>

                {/* AI Fit feedback panel */}
                {fitResult && (
                  <div
                    className={`${styles.fitPanel} ${styles[`fitPanel_${fitResult.level}`] || ""
                      }`}
                  >
                    <div className={styles.fitHeader}>
                      <span
                        className={`${styles.fitBadge} ${styles[`fitBadge_${fitResult.level}`] || ""
                          }`}
                      >
                        {fitResult.level} fit
                      </span>
                    </div>
                    <p className={styles.fitNote}>{fitResult.note}</p>
                  </div>
                )}

                <div className={styles.formControls}>
                  <div className={styles.fitActionGroup}>
                    <button
                      type="button"
                      className={styles.fitBtn}
                      onClick={handleCheckFit}
                      disabled={!canCheckFit}
                    >
                      <Sparkles size={15} color="#ea580c" />
                      {isCheckingFit ? "Checking fit..." : "Check draft fit"}
                    </button>
                    <span className={styles.fitHint}>
                      Relevance only. Not grading correctness. You need at least
                      20 characters.
                    </span>
                  </div>

                  <button
                    type="submit"
                    className={styles.submitBtn}
                    disabled={!canSubmit}
                  >
                    {isSubmitting ? "Posting..." : "Post Your Answer"}
                  </button>
                </div>
              </form>
            </section>
          )}
        </div>

        {/* Sidebar: Related Questions */}
        <aside className={styles.sidebarColumn}>
          <div className={styles.relatedCard}>
            <h3 className={styles.relatedTitle}>Related Questions</h3>

            {similarQuestions.length === 0 ? (
              <p className={styles.relatedEmpty}>No related questions found.</p>
            ) : (
              <div className={styles.relatedList}>
                {similarQuestions.map((item) => (
                  <Link
                    key={item.id}
                    to={`/questions/${item.questionHash}`}
                    className={styles.relatedItem}
                  >
                    <h4 className={styles.relatedItemTitle}>{item.title}</h4>
                    <div className={styles.relatedItemMeta}>
                      <span>
                        {item.author
                          ? `${item.author.firstName} ${item.author.lastName}`
                          : "Student"}
                      </span>
                      <span>{formatDate(item.createdAt)}</span>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
