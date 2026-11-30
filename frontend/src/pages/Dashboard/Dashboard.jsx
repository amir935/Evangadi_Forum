import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { SquarePen, Library, BookOpen, Search, Sparkles, X, MessageSquare } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { fetchQuestions, semanticSearch } from '../../services/forum/forum.service.js';
import { getErrorMessage } from '../../lib/errors.js';
import { useAsync } from '../../lib/useAsync.js';
import { QuestionList, QuestionListSkeleton } from '../../components/QuestionList/QuestionList.jsx';
import { ErrorState, EmptyState } from '../../components/States/States.jsx';
import { cn } from '../../lib/utils.js';
import styles from './Dashboard.module.css';

const SHORTCUTS = [
    { to: '/questions/ask', icon: SquarePen, title: 'New question', text: 'Share context, errors, and what you already tried' },
    { to: '/my-questions', icon: Library, title: 'Your topics', text: 'Filtered list of threads you authored' },
    { to: '/rag-documents', icon: BookOpen, title: 'Knowledge base', text: 'Course library, uploads, and retrieval-backed context for threads' },
];

export default function Dashboard() {
    const { user } = useAuth();
    const [params, setParams] = useSearchParams();
    const search = params.get('search')?.trim() ?? '';
    const mode = params.get('mode') === 'ai' ? 'ai' : 'keyword';

    // newest 100 threads: the default list and the source of the stats
    const feedReq = useAsync(() => fetchQuestions({ limit: 100 }), 'feed');
    // only runs while a search is active
    // AI search needs at least 5 characters (backend rule)
    const tooShortForAi = mode === 'ai' && search.length < 5;

    // only runs while a search is active
    const searchReq = useAsync(
        () =>
            !search || tooShortForAi
                ? Promise.resolve([])
                : mode === 'ai'
                    ? semanticSearch(search)
                    : fetchQuestions({ search }),
        `${mode}|${search}`,
    );

    const active = search ? searchReq : feedReq;
    const status = active.status;
    const results = active.data ?? [];
    const error = active.status === 'error' ? getErrorMessage(active.error, 'Could not load questions.') : '';
    const load = active.reload;
    const feed = useMemo(() => feedReq.data ?? [], [feedReq.data]);

    const stats = useMemo(
        () => [
            { label: 'Questions', value: feed.length },
            { label: 'Replies', value: feed.reduce((n, q) => n + q.answerCount, 0) },
            { label: 'Unanswered', value: feed.filter(q => q.answerCount === 0).length },
            { label: 'Yours', value: feed.filter(q => q.isMine).length },
        ],
        [feed],
    );

    const setMode = next => {
        const p = new URLSearchParams(params);
        if (next === 'ai') p.set('mode', 'ai');
        else p.delete('mode');
        setParams(p);
    };
    const clearSearch = () => setParams({});

    return (
        <div className={styles.page}>
            <section className={cn('card', styles.hero)}>
                <p className="eyebrow">Forum home</p>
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
                <p className={styles.note}>Figures below describe the newest threads in this feed (up to 100 from the API).</p>
                <div className={styles.stats}>
                    {stats.map(s => (
                        <div key={s.label} className={styles.stat}>
                            <span className={styles.statLabel}>{s.label}</span>
                            <span className={styles.statValue}>
                                {feedReq.status === 'loading' ? '–' : s.value}
                            </span>
                        </div>
                    ))}
                </div>
            </section>

            <section className={cn('card', styles.feed)}>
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
                        <span className="badge badge-solid">Newest threads</span>
                    )}
                </header>

                {status === 'loading' && <QuestionListSkeleton />}

                {status === 'error' && (
                    <div className={styles.pad}>
                        <ErrorState title="Could not load the feed" message={error} onRetry={load} />
                    </div>
                )}

                {status === 'ready' && results.length === 0 && (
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
                                    <Link to="/questions/ask" className="btn btn-primary">
                                        Ask the first question
                                    </Link>
                                }
                            >
                                The feed is empty. Start the conversation for your cohort.
                            </EmptyState>
                        )}
                    </div>
                )}

                {status === 'ready' && results.length > 0 && (
                    <QuestionList questions={results} showScore={Boolean(search) && mode === 'ai'} />
                )}
            </section>
        </div>
    );
}
