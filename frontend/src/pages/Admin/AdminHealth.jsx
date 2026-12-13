import { RotateCw } from 'lucide-react';
import { useAsync } from '../../lib/useAsync.js';
import { fetchHealth } from '../../services/admin/admin.service.js';
import { AdminError, StatusPill } from './AdminUi.jsx';
import s from './AdminHealth.module.css';

const TIME = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' });

export default function AdminHealth() {
    const req = useAsync(fetchHealth, 'admin-health');

    if (req.status === 'error') {
        return <AdminError title="Could not load system health" error={req.error} onRetry={req.reload} />;
    }

    return (
        <div className={s.page}>
            <div className={s.healthGrid}>
                {(req.data?.checks ?? Array.from({ length: 6 })).map((c, i) => (
                    <div key={c?.name ?? i} className={`${s.card} ${s.healthCard}`}>
                        {c ? (
                            <>
                                <div className={s.healthTop}>
                                    {c.name}
                                    <StatusPill status={c.status} />
                                </div>
                                <p className={s.healthDetail}>{c.detail}</p>
                            </>
                        ) : (
                            <>
                                <span className={s.skeleton} style={{ width: '45%' }} />
                                <span className={s.skeleton} style={{ width: '80%', marginTop: 12 }} />
                            </>
                        )}
                    </div>
                ))}
            </div>

            <section className={s.card}>
                <div className={s.cardHeader}>
                    <div>
                        <h3 className={s.cardTitle}>Recent errors</h3>
                        <p className={s.cardSub}>Last 50 warnings and errors since the server started</p>
                    </div>
                    <button type="button" className={`${s.btn} ${s.btnSm} ${s.btnOutline}`} onClick={req.reload}>
                        <RotateCw size={13} /> Refresh
                    </button>
                </div>
                {req.data && req.data.recentEvents.length === 0 ? (
                    <div className={s.empty}>
                        <h3>No errors 🎉</h3>
                        <p>Nothing has gone wrong since the server started.</p>
                    </div>
                ) : (
                    <div className={s.log} role="log">
                        {req.status === 'loading' && <span className={s.skeleton} style={{ width: '70%' }} />}
                        {req.data?.recentEvents.map((e, i) => (
                            <div key={`${e.at}-${i}`} className={`${s.logLine} ${e.level === 'warn' ? s.logWarn : ''}`}>
                                <span className={s.logTime}>{TIME.format(new Date(e.at))}</span>
                                <span>{e.text}</span>
                            </div>
                        ))}
                    </div>
                )}
            </section>
        </div>
    );
}
