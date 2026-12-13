import { AlertCircle, RotateCw } from 'lucide-react';
import styles from './States.module.css';

/** Inline error box with an optional retry button. */
export function ErrorState({ title = 'Something went wrong', message, onRetry }) {
    return (
        <div className={`${styles.box} ${styles.error}`} role="alert">
            <AlertCircle size={32} className={styles.errorIcon} />
            <h3>{title}</h3>
            {message && <p>{message}</p>}
            {onRetry && (
                <div className={styles.action}>
                    <button type="button" className={styles.btn} onClick={onRetry}>
                        <RotateCw size={16} /> Try again
                    </button>
                </div>
            )}
        </div>
    );
}

/** Dashed empty-state box. */
export function EmptyState({ icon: Icon, title, children, action }) {
    return (
        <div className={styles.box}>
            {Icon && <Icon size={36} />}
            {title && <h3>{title}</h3>}
            {children && <p>{children}</p>}
            {action && <div className={styles.action}>{action}</div>}
        </div>
    );
}
