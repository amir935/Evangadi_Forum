import { useEffect, useState } from 'react';
import { SearchX } from 'lucide-react';
import { useAsync } from '../../lib/useAsync.js';
import { useAuth } from '../../contexts/useAuth.js';
import { formatDate } from '../../lib/format.js';
import { getErrorMessage } from '../../lib/errors.js';
import { fetchUsers, setMentor, deleteUser } from '../../services/admin/admin.service.js';
import Avatar from '../../components/Avatar/Avatar.jsx';
import { AdminError, Pager, SkeletonRows, StatusPill } from './AdminUi.jsx';
import s from './AdminUsers.module.css';

const FILTERS = [
    { id: 'all', label: 'All' },
    { id: 'mentors', label: 'Mentors' },
    { id: 'telegram', label: 'Telegram connected' },
];

export default function AdminUsers() {
    const [searchInput, setSearchInput] = useState('');
    const [search, setSearch] = useState('');
    const [filter, setFilter] = useState('all');
    const [page, setPage] = useState(1);
    const { user: me } = useAuth();
    const [savingId, setSavingId] = useState(null);
    const [deletingId, setDeletingId] = useState(null);
    const [actionError, setActionError] = useState('');

    // Wait 400 ms after typing stops before searching (fewer requests)
    useEffect(() => {
        const timer = setTimeout(() => {
            setSearch(searchInput.trim());
            setPage(1);
        }, 400);
        return () => clearTimeout(timer);
    }, [searchInput]);

    const req = useAsync(() => fetchUsers({ search, filter, page }), `users|${search}|${filter}|${page}`);
    const users = req.data?.users ?? [];

    const chooseFilter = (id) => {
        setFilter(id);
        setPage(1);
    };

    const toggleMentor = async (u) => {
        setSavingId(u.id);
        setActionError('');
        try {
            await setMentor(u.id, !u.isMentor);
            req.setData((prev) => ({
                ...prev,
                users: prev.users.map((x) => (x.id === u.id ? { ...x, isMentor: !u.isMentor } : x)),
            }));
        } catch (err) {
            setActionError(getErrorMessage(err, 'Could not change the mentor setting.'));
        } finally {
            setSavingId(null);
        }
    };

    const removeUser = async (u) => {
        const name = `${u.firstName} ${u.lastName}`;
        const ok = window.confirm(
            `Delete ${name} (${u.email})?

` +
                `Their ${u.questions} question(s), ${u.answers} answer(s) and their PDFs are deleted too. ` +
                'This cannot be undone.',
        );
        if (!ok) return;

        setDeletingId(u.id);
        setActionError('');
        try {
            await deleteUser(u.id);
            req.setData((prev) => ({
                ...prev,
                total: prev.total - 1,
                users: prev.users.filter((x) => x.id !== u.id),
            }));
            // deleted the last one on this page -> show the page before it
            if (users.length === 1 && page > 1) setPage(page - 1);
        } catch (err) {
            setActionError(getErrorMessage(err, 'Could not delete the user.'));
        } finally {
            setDeletingId(null);
        }
    };

    return (
        <div className={s.page}>
            {actionError && <AdminError title="Action failed" error={{ response: { data: { msg: actionError } } }} />}

            <section className={s.card}>
                <div className={s.toolbar}>
                    <input
                        className={s.search}
                        type="search"
                        placeholder="Filter by name or email…"
                        value={searchInput}
                        onChange={(e) => setSearchInput(e.target.value)}
                        aria-label="Filter users by name or email"
                    />
                    {FILTERS.map((f) => (
                        <button
                            key={f.id}
                            type="button"
                            className={`${s.chip} ${filter === f.id ? s.chipActive : ''}`}
                            onClick={() => chooseFilter(f.id)}
                            aria-pressed={filter === f.id}
                        >
                            {f.label}
                        </button>
                    ))}
                    <span className={s.count}>
                        {req.status === 'ready' ? `${req.data.total} user${req.data.total === 1 ? '' : 's'}` : '— users'}
                    </span>
                </div>

                {req.status === 'error' ? (
                    <div className={s.cardPad}>
                        <AdminError title="Unable to load users" error={req.error} onRetry={req.reload} />
                    </div>
                ) : req.status === 'ready' && users.length === 0 ? (
                    <div className={s.empty}>
                        <SearchX size={36} />
                        <h3>No users match this filter</h3>
                        <p>Try clearing your search or switching back to all users.</p>
                        <button
                            type="button"
                            className={`${s.btn} ${s.btnSm} ${s.btnOutline}`}
                            onClick={() => {
                                setSearchInput('');
                                chooseFilter('all');
                            }}
                        >
                            Reset filters
                        </button>
                    </div>
                ) : (
                    <div className={s.tableWrap}>
                        <table className={s.table}>
                            <thead>
                                <tr>
                                    <th>User</th>
                                    <th>Email</th>
                                    <th>Joined</th>
                                    <th className={s.num}>Questions</th>
                                    <th className={s.num}>Answers</th>
                                    <th>Mentor</th>
                                    <th>Telegram</th>
                                    <th>Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {req.status === 'loading' ? (
                                    <SkeletonRows rows={6} cols={8} />
                                ) : (
                                    users.map((u) => (
                                        <tr key={u.id}>
                                            <td>
                                                <span className={s.person}>
                                                    <Avatar person={u} size={30} />
                                                    <span className={s.strong}>
                                                        {u.firstName} {u.lastName}
                                                    </span>
                                                    {u.isAdmin && <span className={`${s.pill} ${s.busy}`}>Admin</span>}
                                                </span>
                                            </td>
                                            <td>{u.email}</td>
                                            <td>{formatDate(u.createdAt)}</td>
                                            <td className={s.num}>{u.questions}</td>
                                            <td className={s.num}>{u.answers}</td>
                                            <td>
                                                <button
                                                    type="button"
                                                    role="switch"
                                                    aria-checked={u.isMentor}
                                                    aria-label={`Mentor: ${u.firstName} ${u.lastName}`}
                                                    className={`${s.switch} ${u.isMentor ? s.switchOn : ''}`}
                                                    disabled={savingId === u.id}
                                                    onClick={() => toggleMentor(u)}
                                                />
                                            </td>
                                            <td>
                                                <StatusPill status={u.telegramConnected ? 'online' : 'not_set'}>
                                                    {u.telegramConnected ? 'Connected' : 'Not connected'}
                                                </StatusPill>
                                            </td>
                                            <td>
                                                {/* admins (and you) can't be deleted: the server refuses it too */}
                                                {u.isAdmin || u.id === me?.id ? (
                                                    <span className={s.muted}>—</span>
                                                ) : (
                                                    <button
                                                        type="button"
                                                        className={`${s.btn} ${s.btnSm} ${s.btnDangerOutline}`}
                                                        onClick={() => removeUser(u)}
                                                        disabled={deletingId === u.id}
                                                        aria-label={`Delete ${u.firstName} ${u.lastName}`}
                                                    >
                                                        {deletingId === u.id ? 'Deleting…' : 'Delete'}
                                                    </button>
                                                )}
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                )}

                {req.status === 'ready' && (
                    <Pager page={req.data.page} pageSize={req.data.pageSize} total={req.data.total} onPage={setPage} label="users" />
                )}
            </section>
            <p className={s.muted} style={{ fontSize: 12, margin: 0 }}>
                Mentors get a Telegram alert when a question has no answer for a few minutes (they must click
                “Connect Telegram” in the forum first).
            </p>
        </div>
    );
}
