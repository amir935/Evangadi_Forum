import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FileText, Upload, FolderOpen, SearchX } from 'lucide-react';
import { useAsync } from '../../lib/useAsync.js';
import { formatDate } from '../../lib/format.js';
import { getErrorMessage } from '../../lib/errors.js';
import { fetchDocuments, deleteDocument } from '../../services/admin/admin.service.js';
import { AdminError, Pager, SkeletonRows, StatusPill } from './AdminUi.jsx';
import s from './AdminKnowledgeBase.module.css';

// document status in the DB → pill color + label
const STATUS = {
    ready: ['online', 'Ready'],
    processing: ['busy', 'Processing'],
    pending: ['busy', 'Processing'],
    failed: ['down', 'Failed'],
};

const sizeLabel = (bytes) =>
    bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;

export default function AdminKnowledgeBase() {
    const [searchInput, setSearchInput] = useState('');
    const [search, setSearch] = useState('');
    const [page, setPage] = useState(1);

    // Wait 400 ms after typing stops before searching (fewer requests), back to page 1
    useEffect(() => {
        const timer = setTimeout(() => {
            setSearch(searchInput.trim());
            setPage(1);
        }, 400);
        return () => clearTimeout(timer);
    }, [searchInput]);

    const req = useAsync(() => fetchDocuments({ search, page }), `admin-documents|${search}|${page}`);
    const documents = req.data?.documents ?? [];
    const [deletingId, setDeletingId] = useState(null);
    const [error, setError] = useState('');

    const remove = async (doc) => {
        if (!window.confirm(`Delete "${doc.title}" for ${doc.owner}? The PDF and its search index are removed. This cannot be undone.`)) return;
        setDeletingId(doc.id);
        setError('');
        try {
            await deleteDocument(doc.id);
            req.setData((prev) => ({
                ...prev,
                total: prev.total - 1,
                documents: prev.documents.filter((d) => d.id !== doc.id),
            }));
            // deleted the last one on this page -> show the page before it
            if (documents.length === 1 && page > 1) setPage(page - 1);
        } catch (err) {
            setError(getErrorMessage(err, 'Could not delete the document.'));
        } finally {
            setDeletingId(null);
        }
    };

    return (
        <div className={s.page}>
            <div className={s.headRow}>
                <div>
                    <p className={s.eyebrow}>RAG documents</p>
                    <h2 className={s.heading} style={{ fontSize: 20 }}>
                        Uploaded PDFs
                    </h2>
                </div>
                <Link to="/rag-documents" className={`${s.btn} ${s.btnPrimary}`} style={{ height: 36 }}>
                    <Upload size={15} /> Upload PDF
                </Link>
            </div>

            {error && <p className={s.fieldError}>{error}</p>}
            {req.status === 'error' && <AdminError title="Could not load documents" error={req.error} onRetry={req.reload} />}

            <section className={s.card}>
                <div className={s.toolbar}>
                    <input
                        className={s.search}
                        type="search"
                        placeholder="Search by file name or owner…"
                        value={searchInput}
                        onChange={(e) => setSearchInput(e.target.value)}
                        aria-label="Search PDFs by file name or owner"
                    />
                    <span className={s.count}>
                        {req.status === 'ready' ? `${req.data.total} PDF${req.data.total === 1 ? '' : 's'}` : '— PDFs'}
                    </span>
                </div>

                {req.status === 'ready' && req.data.total === 0 && search ? (
                    <div className={s.empty}>
                        <SearchX size={36} />
                        <h3>No PDFs match “{search}”</h3>
                        <p>Try another word, or clear the search.</p>
                    </div>
                ) : req.status === 'ready' && req.data.total === 0 ? (
                    <div className={s.empty}>
                        <FolderOpen size={36} />
                        <h3>No PDFs yet</h3>
                        <p>Students upload course PDFs in the Knowledge base page of the forum.</p>
                    </div>
                ) : (
                    <div className={s.tableWrap}>
                        <table className={s.table}>
                            <thead>
                                <tr>
                                    <th>File</th>
                                    <th>Owner</th>
                                    <th className={s.num}>Size</th>
                                    <th className={s.num}>Pages</th>
                                    <th className={s.num}>Chunks</th>
                                    <th>Status</th>
                                    <th>Uploaded</th>
                                    <th>Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {req.status === 'loading' ? (
                                    <SkeletonRows rows={4} cols={8} />
                                ) : (
                                    documents.map((d) => {
                                        const [pill, label] = STATUS[d.status] ?? ['not_set', d.status];
                                        return (
                                            <tr key={d.id}>
                                                <td>
                                                    <span className={s.fileCell}>
                                                        <FileText size={16} /> {d.title}
                                                    </span>
                                                </td>
                                                <td>{d.owner}</td>
                                                <td className={s.num}>{sizeLabel(d.sizeBytes)}</td>
                                                <td className={s.num}>{d.pages ?? '—'}</td>
                                                <td className={s.num}>{d.chunks || '—'}</td>
                                                <td>
                                                    <StatusPill status={pill}>{label}</StatusPill>
                                                    {d.status === 'failed' && d.error && <span className={s.errorText}>{d.error}</span>}
                                                </td>
                                                <td>{formatDate(d.createdAt)}</td>
                                                <td>
                                                    <button
                                                        type="button"
                                                        className={`${s.btn} ${s.btnSm} ${s.btnDangerOutline}`}
                                                        onClick={() => remove(d)}
                                                        disabled={deletingId === d.id}
                                                    >
                                                        {deletingId === d.id ? 'Deleting…' : 'Delete'}
                                                    </button>
                                                </td>
                                            </tr>
                                        );
                                    })
                                )}
                            </tbody>
                        </table>
                    </div>
                )}

                {req.status === 'ready' && (
                    <Pager page={req.data.page} pageSize={req.data.pageSize} total={req.data.total} onPage={setPage} label="PDFs" />
                )}
            </section>
        </div>
    );
}
