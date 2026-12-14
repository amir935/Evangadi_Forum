import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Clock, PartyPopper, SearchX } from 'lucide-react';
import { useAsync } from '../../lib/useAsync.js';
import { getErrorMessage } from '../../lib/errors.js';
import { formatWaiting } from '../../lib/format.js';
import { fetchStuck, dismissStuck, setStuckDetector } from '../../services/admin/admin.service.js';
import { AdminError, Pager } from './AdminUi.jsx';
import s from './AdminStuck.module.css';

/**
 * One question the AI could not answer yet (it retries every minute).
 * Every other question already has an AI answer, so admins don't post answers here.
 */
function StuckCard({ question, onDone }) {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    const dismiss = async () => {
        setBusy(true);
        setError('');
        try {
            await dismissStuck(question.id);
            onDone(question.id, `“${question.title}” was dismissed.`);
        } catch (err) {
            setError(getErrorMessage(err));
            setBusy(false);
        }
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

            <p className={s.rowMeta}>The AI could not answer this yet. It tries again every minute.</p>
            {error && <p className={s.fieldError}>{error}</p>}

            <div className={s.actionsRow}>
                <Link to={`/questions/${question.id}`} className={`${s.btn} ${s.btnSm} ${s.btnOutline}`}>
                    Open question
                </Link>
                <button type="button" className={s.btnText} onClick={dismiss} disabled={busy}>
                    {busy ? 'Working…' : 'Dismiss'}
                </button>
            </div>
        </article>
    );
}

export default function AdminStuck() {
    const [searchInput, setSearchInput] = useState('');
    const [search, setSearch] = useState('');
    const [page, setPage] = useState(1);

    // Wait 400 ms after typing stops before searching (fewer requests), back to page 1
    useEffect(() => {
        const timer = setTimeout(() => {
            setSearch(searchInput.trim());
            setPage(1);
        }, 400);
        return () => clearTimeout(timer);
    }, [searchInput]);

    const req = useAsync(() => fetchStuck({ search, page }), `admin-stuck|${search}|${page}`);
    const [notice, setNotice] = useState('');
    const [switching, setSwitching] = useState(false);
    const [switchError, setSwitchError] = useState('');

    const removeFromList = (id, message) => {
        req.setData((prev) => ({
            ...prev,
            total: prev.total - 1,
            questions: prev.questions.filter((q) => q.id !== id),
        }));
        setNotice(message);
        // dismissed the last one on this page → show the page before it
        if (req.data.questions.length === 1 && page > 1) setPage(page - 1);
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
                    The AI answers every question within 2 minutes. Only questions it could not answer yet are listed
                    here, and mentors get a Telegram alert after {data?.stuckAfterMinutes ?? '…'} minutes.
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

            <div className={s.card}>
                <div className={s.toolbar} style={{ borderBottom: 'none' }}>
                    <input
                        className={s.search}
                        type="search"
                        placeholder="Search by question title or asker…"
                        value={searchInput}
                        onChange={(e) => setSearchInput(e.target.value)}
                        aria-label="Search stuck questions by title or asker"
                    />
                    <span className={s.count}>
                        {data ? `${data.total} question${data.total === 1 ? '' : 's'}` : '— questions'}
                    </span>
                </div>
            </div>
            {notice && <p className={s.notice}>{notice}</p>}

            {req.status === 'loading' &&
                Array.from({ length: 2 }, (_, i) => (
                    <div key={i} className={`${s.card} ${s.stuckCard}`} aria-hidden>
                        <span className={s.skeleton} style={{ width: '55%' }} />
                        <span className={s.skeleton} style={{ width: '40%', marginTop: 14 }} />
                    </div>
                ))}

            {data && data.total === 0 && search && (
                <div className={`${s.card} ${s.empty}`}>
                    <SearchX size={36} />
                    <h3>No stuck questions match “{search}”</h3>
                    <p>Try another word, or clear the search.</p>
                </div>
            )}

            {data && data.total === 0 && !search && (
                <div className={`${s.card} ${s.empty}`}>
                    <PartyPopper size={36} />
                    <h3>No stuck questions</h3>
                    <p>Every question has been answered by the AI or by the community.</p>
                </div>
            )}

            {data?.questions.map((q) => (
                <StuckCard key={q.id} question={q} onDone={removeFromList} />
            ))}

            {data && (
                <Pager page={data.page} pageSize={data.pageSize} total={data.total} onPage={setPage} label="questions" />
            )}
        </div>
    );
}
