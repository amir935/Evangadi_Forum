import { AlertCircle, RotateCw } from 'lucide-react';
import { getErrorMessage } from '../../lib/errors.js';
import s from './AdminUi.module.css';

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
                <button type="button" className={`${s.btn} ${s.btnSm} ${s.btnOutline}`} onClick={onRetry}>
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
                <button type="button" className={`${s.btn} ${s.btnSm} ${s.btnOutline}`} disabled={page <= 1} onClick={() => onPage(page - 1)}>
                    Previous
                </button>
                <button type="button" className={`${s.btn} ${s.btnSm} ${s.btnOutline}`} disabled={page >= last} onClick={() => onPage(page + 1)}>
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
