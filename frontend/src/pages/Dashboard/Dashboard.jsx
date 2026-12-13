import { useMemo, useRef } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { SquarePen, Library, BookOpen, Search, Sparkles, X, MessageSquare } from 'lucide-react';
import { useAuth } from '../../contexts/useAuth.js';
import { fetchQuestionsPage, fetchQuestionStats, semanticSearch } from '../../services/forum/forum.service.js';
import { getErrorMessage } from '../../lib/errors.js';
import { useAsync } from '../../lib/useAsync.js';
import { QuestionList, QuestionListSkeleton } from '../../components/QuestionList/QuestionList.jsx';
import { ErrorState, EmptyState } from '../../components/States/States.jsx';
import Pagination from '../../components/Pagination/Pagination.jsx';
import { cn } from '../../lib/utils.js';
import styles from './Dashboard.module.css';

const SHORTCUTS = [
    { to: '/questions/ask', icon: SquarePen, title: 'New question', text: 'Share context, errors, and what you already tried' },
    { to: '/my-questions', icon: Library, title: 'Your topics', text: 'Filtered list of threads you authored' },
    { to: '/rag-documents', icon: BookOpen, title: 'Knowledge base', text: 'Course library, uploads, and retrieval-backed context for threads' },
];

const PAGE_SIZE = 10;

export default function Dashboard() {
    const { user } = useAuth();
    const [params, setParams] = useSearchParams();
    const feedRef = useRef(null);
    const search = params.get('search')?.trim() ?? '';
    const mode = params.get('mode') === 'ai' ? 'ai' : 'keyword';
    const page = Math.max(1, Math.floor(Number(params.get('page'))) || 1);

    // forum-wide numbers for the cards (not just the visible page)
    const statsReq = useAsync(fetchQuestionStats, 'stats');

    // AI search needs at least 5 characters (backend rule)
    const isAi = Boolean(search) && mode === 'ai';
    const tooShortForAi = isAi && search.length < 5;

    // feed and keyword search: the backend sends one page at a time
    const listReq = useAsync(
        () => (isAi ? Promise.resolve(null) : fetchQuestionsPage({ search, page, limit: PAGE_SIZE })),
        `list|${mode}|${search}|${page}`,
    );
    // AI search returns its best matches at once; we page through them here,
    // so changing page doesn't call the AI again
    const aiReq = useAsync(
        () => (isAi && !tooShortForAi ? semanticSearch(search) : Promise.resolve([])),
        `ai|${isAi}|${search}`,
    );

    const active = isAi ? aiReq : listReq;
    const status = active.status;
    const error = active.status === 'error' ? getErrorMessage(active.error, 'Could not load questions.') : '';
    const load = active.reload;

    const aiMatches = useMemo(() => aiReq.data ?? [], [aiReq.data]);
    const total = isAi ? aiMatches.length : (listReq.data?.total ?? 0);
    const results = isAi
        ? aiMatches.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
        : (listReq.data?.questions ?? []);

    const stats = useMemo(() => {
        const s = statsReq.data;
        return [
            { label: 'Questions', value: s?.questions },
            { label: 'Replies', value: s?.replies },
            { label: 'Unanswered', value: s?.unanswered },
            { label: 'Yours', value: s?.mine },
        ];
    }, [statsReq.data]);

    const setPage = next => {
        const p = new URLSearchParams(params);
        if (next > 1) p.set('page', String(next));
        else p.delete('page');
        setParams(p);
        feedRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
    const setMode = next => {
        const p = new URLSearchParams(params);
        if (next === 'ai') p.set('mode', 'ai');
        else p.delete('mode');
        p.delete('page'); // new results start on page 1
        setParams(p);
    };
    const clearSearch = () => setParams({});

    return (
        <div className={styles.page}>
            <section className={cn(styles.card, styles.hero)}>
                <p className={styles.eyebrow}>Forum home</p>
                <h2 className={styles.greeting}>Good to see you, {user.firstName}.</h2>
                <p className={styles.intro}>
                    Start a topic, revisit your own threads, or skim the live feed. Search above works from any page
                    once you are back on Home.
                </p>

                <div className={styles.shortcuts}>
                    {SHORTCUTS.map(({ to, icon: Icon, title, text }) => (
                        <Link key={to} to={to} className={styles.shortcut}>
                            <span className={styles.shortcutIcon}>
                                <Icon size={18} />
                            </span>
                            <span>
                                <span className={styles.shortcutTitle}>{title}</span>
                                <span className={styles.shortcutText}>{text}</span>
                            </span>
                        </Link>
                    ))}
                </div>

                <hr className={styles.rule} />
                <p className={styles.note}>Figures below cover the whole forum.</p>
                <div className={styles.stats}>
                    {stats.map(s => (
                        <div key={s.label} className={styles.stat}>
                            <span className={styles.statLabel}>{s.label}</span>
                            <span className={styles.statValue}>
                                {s.value ?? '–'}
                            </span>
                        </div>
                    ))}
                </div>
            </section>

            <section ref={feedRef} className={cn(styles.card, styles.feed)}>
                <header className={styles.feedHead}>
                    <div>
                        <h2 className={styles.feedTitle}>{search ? 'Search results' : 'Discussion feed'}</h2>
                        <p className={styles.feedSub}>
                            {search ? (
                                <>
                                    {mode === 'ai' ? 'AI similarity' : 'Keyword'} matches for <strong>“{search}”</strong>
                                    <button className={styles.clear} onClick={clearSearch}>
                                        <X size={12} /> Clear
                                    </button>
                                </>
                            ) : (
                                'Your threads use a slim left accent in this list.'
                            )}
                        </p>
                    </div>
                    {search ? (
                        <div className={styles.toggle} role="group" aria-label="Search mode">
                            <button
                                className={cn(mode === 'keyword' && styles.toggleOn)}
                                onClick={() => setMode('keyword')}
                                aria-pressed={mode === 'keyword'}
                            >
                                <Search size={14} /> Keyword
                            </button>
                            <button
                                className={cn(mode === 'ai' && styles.toggleOn)}
                                onClick={() => setMode('ai')}
                                aria-pressed={mode === 'ai'}
                            >
                                <Sparkles size={14} /> AI similarity
                            </button>
                        </div>
                    ) : (
                        <span className={styles.badge}>Newest threads</span>
                    )}
                </header>

                {status === 'loading' && <QuestionListSkeleton />}

                {status === 'error' && (
                    <div className={styles.pad}>
                        <ErrorState title="Could not load the feed" message={error} onRetry={load} />
                    </div>
                )}

                {status === 'ready' && total === 0 && (
                    <div className={styles.pad}>
                        {search ? (
                            <EmptyState icon={Search} title="No matching questions">
                                {mode === 'keyword'
                                    ? 'No titles or bodies contain that text. Try AI similarity to find questions with related meaning.'
                                    : tooShortForAi
                                        ? 'AI search needs at least 5 characters. Add a few more words.'
                                        : 'Nothing in the forum looks conceptually close. Try different wording, or ask it as a new question.'}
                            </EmptyState>
                        ) : (
                            <EmptyState
                                icon={MessageSquare}
                                title="No questions yet"
                                action={
                                    <Link to="/questions/ask" className={styles.btnPrimary}>
                                        Ask the first question
                                    </Link>
                                }
                            >
                                The feed is empty. Start the conversation for your cohort.
                            </EmptyState>
                        )}
                    </div>
                )}

                {status === 'ready' && total > 0 && (
                    <>
                        <QuestionList questions={results} showScore={isAi} />
                        <Pagination page={page} pageSize={PAGE_SIZE} total={total} onPage={setPage} />
                    </>
                )}
            </section>
        </div>
    );
}
