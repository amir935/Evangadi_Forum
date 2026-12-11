import { useState } from 'react';
import { Link } from 'react-router-dom';
import { MessageSquare, Inbox } from 'lucide-react';
import { useAsync } from '../../lib/useAsync.js';
import { formatDate } from '../../lib/format.js';
import { fetchModeration, removeQuestion, removeAnswer } from '../../services/admin/admin.service.js';
import { AdminError, Pager, RemoveDialog } from './AdminUi.jsx';
import s from './AdminPages.module.css';

export default function AdminModeration() {
    const [type, setType] = useState('questions');
    const [page, setPage] = useState(1);
    const [removing, setRemoving] = useState(null); // the item in the dialog
    const [notice, setNotice] = useState('');

    const req = useAsync(() => fetchModeration({ type, page }), `moderation|${type}|${page}`);
    const items = req.data?.items ?? [];

    const switchTab = (next) => {
        setType(next);
        setPage(1);
        setNotice('');
    };

    const confirmRemove = async (reason) => {
        if (type === 'questions') await removeQuestion(removing.id, reason);
        else await removeAnswer(removing.id, reason);
        req.setData((prev) => ({
            ...prev,
            items: prev.items.filter((x) => x.id !== removing.id),
            total: prev.total - 1,
        }));
        setNotice(`${type === 'questions' ? 'Question' : 'Answer'} removed. The author was notified on Telegram if connected.`);
        setRemoving(null);
    };

    return (
        <div className={s.page}>
            <div className={s.tabs} role="tablist">
                {['questions', 'answers'].map((t) => (
                    <button
                        key={t}
                        type="button"
                        role="tab"
                        aria-selected={type === t}
                        className={`${s.tab} ${type === t ? s.tabActive : ''}`}
                        onClick={() => switchTab(t)}
                    >
                        {t === 'questions' ? 'Questions' : 'Answers'}
                    </button>
                ))}
            </div>

            {notice && <p className={s.notice}>{notice}</p>}

            {req.status === 'error' && <AdminError title="Could not load content" error={req.error} onRetry={req.reload} />}

            <section className={s.card}>
                {req.status === 'loading' && (
                    <ul className={s.list}>
                        {Array.from({ length: 5 }, (_, i) => (
                            <li key={i} className={s.row} aria-hidden>
                                <span style={{ flex: 1 }}>
                                    <span className={s.skeleton} style={{ width: '55%' }} />
                                    <span className={s.skeleton} style={{ width: '30%', marginTop: 8 }} />
                                </span>
                            </li>
                        ))}
                    </ul>
                )}

                {req.status === 'ready' && items.length === 0 && (
                    <div className={s.empty}>
                        <Inbox size={36} />
                        <h3>Nothing here</h3>
                        <p>There are no {type} to review.</p>
                    </div>
                )}

                {req.status === 'ready' && items.length > 0 && (
                    <ul className={s.list}>
                        {items.map((item) => (
                            <li key={item.id} className={s.row}>
                                <div className={s.rowMain}>
                                    {type === 'questions' ? (
                                        <Link to={`/questions/${item.id}`} className={s.rowTitle}>
                                            {item.title}
                                        </Link>
                                    ) : (
                                        <p className={s.rowTitle} style={{ whiteSpace: 'normal' }}>
                                            {item.preview}
                                        </p>
                                    )}
                                    <p className={s.rowMeta}>
                                        {item.author} · {formatDate(item.createdAt)}
                                        {type === 'questions' ? (
                                            <>
                                                {' · '}
                                                <MessageSquare size={12} /> {item.replies} {item.replies === 1 ? 'reply' : 'replies'}
                                            </>
                                        ) : (
                                            <>
                                                {' · on '}
                                                <Link to={`/questions/${item.questionHash}`} className={s.link}>
                                                    {item.questionTitle}
                                                </Link>
                                            </>
                                        )}
                                    </p>
                                </div>
                                <div className={s.rowActions}>
                                    <button
                                        type="button"
                                        className={`btn ${s.btnSm} ${s.btnDangerOutline}`}
                                        onClick={() => setRemoving(item)}
                                    >
                                        Remove
                                    </button>
                                </div>
                            </li>
                        ))}
                    </ul>
                )}

                {req.status === 'ready' && (
                    <Pager page={req.data.page} pageSize={req.data.pageSize} total={req.data.total} onPage={setPage} label={type} />
                )}
            </section>

            {removing && (
                <RemoveDialog
                    title={type === 'questions' ? 'Remove this question?' : 'Remove this answer?'}
                    quote={type === 'questions' ? removing.title : removing.preview.slice(0, 140)}
                    onCancel={() => setRemoving(null)}
                    onConfirm={confirmRemove}
                />
            )}
        </div>
    );
}
