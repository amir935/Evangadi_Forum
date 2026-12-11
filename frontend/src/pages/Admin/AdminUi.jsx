import { useState } from 'react';
import { AlertCircle, RotateCw, X } from 'lucide-react';
import { getErrorMessage } from '../../lib/errors.js';
import s from './AdminPages.module.css';

const STATUS_LABEL = { online: 'Online', busy: 'Busy', down: 'Down', not_set: 'Not set' };

/** Green "Online" / amber "Busy" / red "Down" / grey "Not set" */
export function StatusPill({ status, children }) {
    return <span className={`${s.pill} ${s[status] ?? s.not_set}`}>{children ?? STATUS_LABEL[status] ?? status}</span>;
}

/** Red box with a retry button, used when a page can't load its data. */
export function AdminError({ title = 'Something went wrong', error, onRetry }) {
    return (
        <div className={s.errorBox} role="alert">
            <span style={{ display: 'flex', gap: 10 }}>
                <AlertCircle size={18} />
                <span>
                    <strong>{title}</strong>
                    {getErrorMessage(error)}
                </span>
            </span>
            {onRetry && (
                <button type="button" className={`btn ${s.btnSm} ${s.btnOutline}`} onClick={onRetry}>
                    <RotateCw size={14} /> Try again
                </button>
            )}
        </div>
    );
}

/** "Showing 1–10 of 23"  [Previous] [Next] */
export function Pager({ page, pageSize, total, onPage, label = 'items' }) {
    if (!total) return null;
    const from = (page - 1) * pageSize + 1;
    const to = Math.min(page * pageSize, total);
    const last = Math.max(1, Math.ceil(total / pageSize));
    return (
        <div className={s.pager}>
            <span>
                Showing {from}–{to} of {total} {label}
            </span>
            <div className={s.pagerButtons}>
                <button type="button" className={`btn ${s.btnSm} ${s.btnOutline}`} disabled={page <= 1} onClick={() => onPage(page - 1)}>
                    Previous
                </button>
                <button type="button" className={`btn ${s.btnSm} ${s.btnOutline}`} disabled={page >= last} onClick={() => onPage(page + 1)}>
                    Next
                </button>
            </div>
        </div>
    );
}

/** Grey shimmering table rows while data loads. */
export function SkeletonRows({ rows = 6, cols = 6 }) {
    return Array.from({ length: rows }, (_, r) => (
        <tr key={r} aria-hidden>
            {Array.from({ length: cols }, (_, c) => (
                <td key={c}>
                    <span className={s.skeleton} style={{ width: c === 0 ? '70%' : '50%' }} />
                </td>
            ))}
        </tr>
    ));
}

/**
 * "Remove this question?" dialog with a required reason (sent to the author).
 * onConfirm(reason) must return a promise; errors are shown inside the dialog.
 */
export function RemoveDialog({ title, quote, onCancel, onConfirm }) {
    const [reason, setReason] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    const submit = async (e) => {
        e.preventDefault();
        if (reason.trim().length < 5) {
            setError('Please write a reason (at least 5 characters).');
            return;
        }
        setBusy(true);
        setError('');
        try {
            await onConfirm(reason.trim());
        } catch (err) {
            setError(getErrorMessage(err, 'Could not remove it. Please try again.'));
            setBusy(false);
        }
    };

    return (
        <div className={s.backdrop} role="presentation" onMouseDown={(e) => e.target === e.currentTarget && !busy && onCancel()}>
            <form className={s.modal} role="dialog" aria-modal="true" aria-labelledby="remove-title" onSubmit={submit}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
                    <h2 id="remove-title">{title}</h2>
                    <button type="button" className={s.btnText} onClick={onCancel} disabled={busy} aria-label="Close">
                        <X size={18} />
                    </button>
                </div>
                <p className={s.modalQuote}>“{quote}”</p>
                <label className={s.label} htmlFor="remove-reason">
                    Reason (sent to the author) <span className={s.required}>*</span>
                </label>
                <textarea
                    id="remove-reason"
                    className={s.textarea}
                    style={{ minHeight: 96 }}
                    value={reason}
                    maxLength={500}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="e.g. Please share the specific error instead of asking for full project code."
                    autoFocus
                />
                {error && <p className={s.fieldError}>{error}</p>}
                <div className={s.modalActions}>
                    <button type="button" className={`btn ${s.btnSm} ${s.btnOutline}`} onClick={onCancel} disabled={busy}>
                        Cancel
                    </button>
                    <button type="submit" className={`btn ${s.btnSm} ${s.btnDanger}`} disabled={busy}>
                        {busy ? 'Removing…' : 'Remove'}
                    </button>
                </div>
            </form>
        </div>
    );
}
