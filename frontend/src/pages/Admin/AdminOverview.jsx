import { Link } from 'react-router-dom';
import { Users, MessageCircle, CheckCircle2, Clock, Sparkles } from 'lucide-react';
import { useAuth } from '../../contexts/useAuth.js';
import { useAsync } from '../../lib/useAsync.js';
import { timeAgo, formatWaiting } from '../../lib/format.js';
import { fetchOverview } from '../../services/admin/admin.service.js';
import Avatar from '../../components/Avatar/Avatar.jsx';
import { AdminError } from './AdminUi.jsx';
import s from './AdminOverview.module.css';

const greeting = () => {
    const h = new Date().getHours();
    return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
};

const DAY = new Intl.DateTimeFormat(undefined, { weekday: 'short' });

export default function AdminOverview() {
    const { user } = useAuth();
    const req = useAsync(fetchOverview, 'admin-overview');
    const data = req.data;

    const stats = data
        ? [
              { label: 'Total users', icon: Users, value: data.stats.users, delta: `+${data.stats.usersThisWeek} this week` },
              { label: 'Questions', icon: MessageCircle, value: data.stats.questions, delta: `+${data.stats.questionsThisWeek} this week` },
              { label: 'Answers', icon: CheckCircle2, value: data.stats.answers, delta: `+${data.stats.answersThisWeek} this week` },
              { label: 'Unanswered', icon: Clock, value: data.stats.unanswered, delta: `+${data.stats.unansweredToday} today`, warn: true },
          ]
        : [];
    const maxDay = data ? Math.max(1, ...data.activity.map((d) => d.count)) : 1;
    const weekTotal = data ? data.activity.reduce((sum, d) => sum + d.count, 0) : 0;

    return (
        <div className={s.page}>
            <div>
                <p className={s.eyebrow}>Admin console</p>
                <h2 className={s.heading}>
                    {greeting()}, {user?.firstName}.
                </h2>
            </div>

            {req.status === 'error' && <AdminError title="Could not load the overview" error={req.error} onRetry={req.reload} />}

            <div className={s.stats}>
                {(req.status === 'loading' ? Array.from({ length: 4 }) : stats).map((st, i) => (
                    <div key={st?.label ?? i} className={`${s.card} ${s.stat}`}>
                        {st ? (
                            <>
                                <div className={s.statTop}>
                                    {st.label} <st.icon size={15} />
                                </div>
                                <span className={`${s.statDelta} ${st.warn ? s.statDeltaWarn : ''}`}>{st.delta}</span>
                                <p className={s.statValue}>{st.value.toLocaleString()}</p>
                            </>
                        ) : (
                            <>
                                <span className={s.skeleton} style={{ width: '50%' }} />
                                <span className={s.skeleton} style={{ width: '35%', height: 24, marginTop: 14 }} />
                            </>
                        )}
                    </div>
                ))}
            </div>

            <section className={s.card}>
                <div className={s.cardHeader}>
                    <h3 className={s.cardTitle}>
                        Needs attention
                        {data && (
                            <span className={s.waiting}>
                                {data.stats.unanswered} unanswered · newest {data.needsAttention.length} shown
                            </span>
                        )}
                    </h3>
                    <Link to="/admin/stuck" className={s.link}>
                        View all stuck questions →
                    </Link>
                </div>
                {req.status === 'loading' && (
                    <div className={s.cardPad}>
                        <span className={s.skeleton} style={{ width: '60%' }} />
                    </div>
                )}
                {data && data.needsAttention.length === 0 && (
                    <div className={s.empty}>
                        <h3>All caught up 🎉</h3>
                        <p>Every question older than {data.stuckAfterMinutes} minutes has an answer.</p>
                    </div>
                )}
                {data && data.needsAttention.length > 0 && (
                    <ul className={s.list}>
                        {data.needsAttention.map((q) => (
                            <li key={q.id} className={s.row}>
                                <div className={s.rowMain}>
                                    <Link to={`/questions/${q.id}`} className={s.rowTitle}>
                                        {q.title}
                                    </Link>
                                    <p className={s.rowMeta}>
                                        Asked by {q.author} ·{' '}
                                        <span className={s.waiting}>
                                            <Clock size={11} /> waiting {formatWaiting(q.waitingMinutes)}
                                        </span>
                                    </p>
                                </div>
                                <div className={s.rowActions}>
                                    <Link to={`/questions/${q.id}`} className={`${s.btn} ${s.btnSm} ${s.btnOutline}`}>
                                        View
                                    </Link>
                                    <Link to="/admin/stuck" className={`${s.btn} ${s.btnSm} ${s.btnAi}`}>
                                        <Sparkles size={13} /> {q.draft ? 'AI draft' : 'Answer'}
                                    </Link>
                                </div>
                            </li>
                        ))}
                    </ul>
                )}
            </section>

            <div className={s.twoCol}>
                <section className={s.card}>
                    <div className={s.cardHeader}>
                        <div>
                            <h3 className={s.cardTitle}>Activity (last 7 days)</h3>
                            <p className={s.cardSub}>New student questions posted per day</p>
                        </div>
                        {data && <span className={s.muted} style={{ fontSize: 12 }}>Total: {weekTotal}</span>}
                    </div>
                    <div className={s.chart} role="img" aria-label="Questions per day for the last 7 days">
                        {(data?.activity ?? Array.from({ length: 7 }, () => ({ count: 0, day: '' }))).map((d, i) => (
                            <div key={d.day || i} className={s.bar}>
                                <span className={s.barValue}>{data ? d.count : ''}</span>
                                <span
                                    className={s.barFill}
                                    style={{ height: `${(d.count / maxDay) * 100}%`, opacity: data ? 1 : 0.25 }}
                                />
                                <span>{d.day ? DAY.format(new Date(`${d.day}T12:00:00`)) : '·'}</span>
                            </div>
                        ))}
                    </div>
                </section>

                <section className={s.card}>
                    <div className={s.cardHeader}>
                        <h3 className={s.cardTitle}>Recent sign-ups</h3>
                        <Link to="/admin/users" className={s.link}>
                            All users
                        </Link>
                    </div>
                    <ul className={s.list}>
                        {data?.recentSignups.map((u) => (
                            <li key={u.id} className={s.row}>
                                <div className={s.person}>
                                    <Avatar person={u} size={32} />
                                    <div className={s.rowMain}>
                                        <p className={s.rowTitle}>
                                            {u.firstName} {u.lastName}
                                        </p>
                                        <p className={s.rowMeta}>{u.email}</p>
                                    </div>
                                </div>
                                <span className={s.muted} style={{ fontSize: 12, whiteSpace: 'nowrap' }}>
                                    {timeAgo(u.createdAt)}
                                </span>
                            </li>
                        ))}
                    </ul>
                </section>
            </div>
        </div>
    );
}
