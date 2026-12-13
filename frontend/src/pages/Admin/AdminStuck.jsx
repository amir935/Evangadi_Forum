import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Clock, Sparkles, PartyPopper } from 'lucide-react';
import { useAsync } from '../../lib/useAsync.js';
import { getErrorMessage } from '../../lib/errors.js';
import { formatWaiting } from '../../lib/format.js';
import { fetchStuck, postDraftAsAnswer, dismissStuck, setStuckDetector } from '../../services/admin/admin.service.js';
import { AdminError } from './AdminUi.jsx';
import s from './AdminStuck.module.css';

/** One stuck question: AI draft (if any), edit it, post it as a real answer, or dismiss. */
function StuckCard({ question, onDone }) {
    const [editing, setEditing] = useState(!question.draft); // no draft → write an answer directly
    const [text, setText] = useState(question.draft ?? '');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    const run = async (action, message) => {
        setBusy(true);
        setError('');
        try {
            await action();
            onDone(question.id, message);
        } catch (err) {
            setError(getErrorMessage(err));
            setBusy(false);
        }
    };

    const post = () => {
        if (text.trim().length < 20) {
            setError('The answer must be at least 20 characters.');
            return;
        }
        run(() => postDraftAsAnswer(question.id, text), `Answer posted on “${question.title}”.`);
    };

    return (
        <article className={`${s.card} ${s.stuckCard}`}>
            <div className={s.stuckHead}>
                <div className={s.rowMain}>
                    <Link to={`/questions/${question.id}`} className={s.rowTitle} style={{ whiteSpace: 'normal' }}>
                        {question.title}
                    </Link>
                    <p className={s.rowMeta}>Asked by {question.author}</p>
                </div>
                <span className={s.waiting}>
                    <Clock size={11} /> Waiting {formatWaiting(question.waitingMinutes)}
                </span>
            </div>

            {question.draft && !editing && (
                <div className={s.draft}>
                    <div className={s.draftHead}>
                        <span>AI draft answer</span>
                        <span className={s.draftTag}>
                            <Sparkles size={11} /> AI-generated
                        </span>
                    </div>
                    {text}
                </div>
            )}

            {editing && (
                <textarea
                    className={s.textarea}
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    placeholder="Write an answer for this student…"
                    aria-label={`Answer for ${question.title}`}
                />
            )}

            {!question.draft && !editing && <p className={s.rowMeta}>No AI draft yet.</p>}
            {error && <p className={s.fieldError}>{error}</p>}

            <div className={s.actionsRow}>
                <button type="button" className={`${s.btn} ${s.btnPrimary} ${s.btnSm}`} onClick={post} disabled={busy}>
                    {busy ? 'Working…' : 'Post as answer'}
                </button>
                {question.draft && (
                    <button type="button" className={`${s.btn} ${s.btnSm} ${s.btnOutline}`} onClick={() => setEditing((v) => !v)} disabled={busy}>
                        {editing ? 'Preview' : 'Edit draft'}
                    </button>
                )}
                <button
                    type="button"
                    className={s.btnText}
                    onClick={() => run(() => dismissStuck(question.id), `“${question.title}” was dismissed.`)}
                    disabled={busy}
                >
                    Dismiss
                </button>
            </div>
        </article>
    );
}

export default function AdminStuck() {
    const req = useAsync(fetchStuck, 'admin-stuck');
    const [notice, setNotice] = useState('');
    const [switching, setSwitching] = useState(false);
    const [switchError, setSwitchError] = useState('');

    const removeFromList = (id, message) => {
        req.setData((prev) => ({ ...prev, questions: prev.questions.filter((q) => q.id !== id) }));
        setNotice(message);
    };

    const toggleDetector = async () => {
        const next = !req.data.detectorEnabled;
        setSwitching(true);
        setSwitchError('');
        try {
            await setStuckDetector(next);
            req.setData((prev) => ({ ...prev, detectorEnabled: next }));
        } catch (err) {
            setSwitchError(getErrorMessage(err));
        } finally {
            setSwitching(false);
        }
    };

    if (req.status === 'error') {
        return <AdminError title="Could not load stuck questions" error={req.error} onRetry={req.reload} />;
    }

    const data = req.data;

    return (
        <div className={s.page}>
            <div className={`${s.card} ${s.infoBar}`}>
                <span>
                    Questions with no answer after {data?.stuckAfterMinutes ?? '…'} minutes. Mentors get a Telegram alert
                    and an AI draft is prepared.
                </span>
                {data && (
                    <span className={s.infoRight}>
                        <span>Mentors reachable: {data.mentorsReachable}</span>
                        <span className={s.switchLabel}>
                            Stuck detector: {data.detectorEnabled ? 'On' : 'Off'}
                            <button
                                type="button"
                                role="switch"
                                aria-checked={data.detectorEnabled}
                                aria-label="Stuck detector"
                                className={`${s.switch} ${data.detectorEnabled ? s.switchOn : ''}`}
                                disabled={switching}
                                onClick={toggleDetector}
                            />
                        </span>
                    </span>
                )}
            </div>

            {switchError && <p className={s.fieldError}>{switchError}</p>}
            {notice && <p className={s.notice}>{notice}</p>}

            {req.status === 'loading' &&
                Array.from({ length: 2 }, (_, i) => (
                    <div key={i} className={`${s.card} ${s.stuckCard}`} aria-hidden>
                        <span className={s.skeleton} style={{ width: '55%' }} />
                        <span className={s.skeleton} style={{ width: '100%', height: 70, marginTop: 14 }} />
                    </div>
                ))}

            {data && data.questions.length === 0 && (
                <div className={`${s.card} ${s.empty}`}>
                    <PartyPopper size={36} />
                    <h3>No stuck questions</h3>
                    <p>Every question older than {data.stuckAfterMinutes} minutes has an answer or was dismissed.</p>
                </div>
            )}

            {data?.questions.map((q) => (
                <StuckCard key={q.id} question={q} onDone={removeFromList} />
            ))}
        </div>
    );
}
