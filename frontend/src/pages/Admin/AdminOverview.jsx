import { Link } from 'react-router-dom';
import { Users, MessageCircle, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../../contexts/useAuth.js';
import { useAsync } from '../../lib/useAsync.js';
import { timeAgo } from '../../lib/format.js';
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
                {(req.status === 'loading' ? Array.from({ length: 3 }) : stats).map((st, i) => (
                    <div key={st?.label ?? i} className={`${s.card} ${s.stat}`}>
                        {st ? (
                            <>
                                <div className={s.statTop}>
                                    {st.label} <st.icon size={15} />
                                </div>
                                <span className={s.statDelta}>{st.delta}</span>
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
