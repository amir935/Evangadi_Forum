import { ChevronLeft, ChevronRight } from 'lucide-react';
import styles from './Pagination.module.css';

/**
 * Page numbers to show: always the first and last page, the current page and
 * its neighbours, and "…" for the gaps.  e.g. 1 … 4 [5] 6 … 12
 */
function pageItems(page, totalPages) {
    const pages = new Set([1, totalPages, page - 1, page, page + 1]);
    const sorted = [...pages].filter(p => p >= 1 && p <= totalPages).sort((a, b) => a - b);
    const items = [];
    sorted.forEach((p, i) => {
        if (i > 0 && p - sorted[i - 1] > 1) items.push(`gap-${p}`);
        items.push(p);
    });
    return items;
}

/**
 * "Showing 11–20 of 57 questions"   ‹ 1 [2] 3 … 6 ›
 * Renders nothing when everything fits on one page.
 */
export default function Pagination({ page, pageSize, total, onPage, label = 'questions' }) {
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    if (total <= pageSize) return null;

    const from = (page - 1) * pageSize + 1;
    const to = Math.min(page * pageSize, total);

    return (
        <nav className={styles.pagination} aria-label="Pagination">
            <span className={styles.summary}>
                Showing {from}–{to} of {total} {label}
            </span>

            <div className={styles.pages}>
                <button
                    type="button"
                    className={styles.arrow}
                    onClick={() => onPage(page - 1)}
                    disabled={page <= 1}
                    aria-label="Previous page"
                >
                    <ChevronLeft size={16} />
                </button>

                {pageItems(page, totalPages).map(item =>
                    typeof item === 'string' ? (
                        <span key={item} className={styles.gap} aria-hidden="true">
                            …
                        </span>
                    ) : (
                        <button
                            key={item}
                            type="button"
                            className={item === page ? `${styles.page} ${styles.current}` : styles.page}
                            onClick={() => onPage(item)}
                            aria-current={item === page ? 'page' : undefined}
                            aria-label={`Page ${item}`}
                        >
                            {item}
                        </button>
                    ),
                )}

                <button
                    type="button"
                    className={styles.arrow}
                    onClick={() => onPage(page + 1)}
                    disabled={page >= totalPages}
                    aria-label="Next page"
                >
                    <ChevronRight size={16} />
                </button>
            </div>
        </nav>
    );
}
