import { useEffect, useRef, useState } from 'react';
import {
  FileText,
  Trash2,
  Upload,
  Send,
  Search,
  Sparkles,
  Eye,
  Loader2,
} from 'lucide-react';
import RagAnswerBody from '../../components/RagAnswerBody/RagAnswerBody';
import {
  listDocuments,
  uploadPdf,
  deleteDocument,
  searchInDocument,
  queryDocument,
  fetchPdfObjectUrl,
} from '../../services/rag/rag.service.js';
import styles from './RagDocuments.module.css';

const MAX_BYTES = 10 * 1024 * 1024;
const POLL_MS = 3000;

const TABS = [
  { id: 'ask', label: 'Ask AI', icon: Sparkles },
  { id: 'search', label: 'Search', icon: Search },
  { id: 'preview', label: 'Preview', icon: Eye },
];

const formatSize = bytes =>
  bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / 1024 / 1024).toFixed(1)} MB`;

export default function RagDocuments() {
  const fileInputRef = useRef(null);

  const [documents, setDocuments] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [listError, setListError] = useState('');

  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');

  const [activeId, setActiveId] = useState(null);
  const [tab, setTab] = useState('ask');
  const [isDeleting, setIsDeleting] = useState(false);

  const [askQuery, setAskQuery] = useState('');
  const [isAsking, setIsAsking] = useState(false);
  const [askResult, setAskResult] = useState(null);
  const [askError, setAskError] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [searchResults, setSearchResults] = useState(null);
  const [searchError, setSearchError] = useState('');

  const [preview, setPreview] = useState({ id: null, url: null, error: '' });

  const activeDoc = documents.find(doc => doc.document_id === activeId) || null;
  const hasProcessing = documents.some(doc => doc.status === 'processing');

  useEffect(() => {
    listDocuments()
      .then(setDocuments)
      .catch(error => setListError(error.message))
      .finally(() => setIsLoading(false));
  }, []);

  useEffect(() => {
    if (!hasProcessing) return undefined;
    const timer = setInterval(() => {
      listDocuments().then(setDocuments).catch(() => { });
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [hasProcessing]);

  const previewId =
    tab === 'preview' && activeDoc?.status === 'ready' ? activeDoc.document_id : null;

  useEffect(() => {
    if (!previewId) return undefined;

    let objectUrl = null;
    let cancelled = false;

    fetchPdfObjectUrl(previewId)
      .then(url => {
        if (cancelled) {
          URL.revokeObjectURL(url);
          return;
        }
        objectUrl = url;
        setPreview({ id: previewId, url, error: '' });
      })
      .catch(error => {
        if (!cancelled) setPreview({ id: previewId, url: null, error: error.message });
      });

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [previewId]);

  const previewMatches = previewId !== null && preview.id === previewId;
  const pdfUrl = previewMatches ? preview.url : null;
  const pdfError = previewMatches ? preview.error : '';
  const isPdfLoading = previewId !== null && !previewMatches;

  const selectDocument = doc => {
    setActiveId(doc.document_id);
    setTab('ask');
    setAskResult(null);
    setAskError('');
    setSearchResults(null);
    setSearchError('');
  };

  const handleFileChosen = async event => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setUploadError('');
    if (file.type !== 'application/pdf') {
      setUploadError('Only PDF files are allowed.');
      return;
    }
    if (file.size > MAX_BYTES) {
      setUploadError('The file is larger than 10 MB.');
      return;
    }

    setIsUploading(true);
    try {
      const created = await uploadPdf(file);
      setDocuments(current => [created, ...current]);
      selectDocument(created);
    } catch (error) {
      setUploadError(error.message);
    } finally {
      setIsUploading(false);
    }
  };

  const handleDelete = async () => {
    if (!activeDoc) return;
    if (!window.confirm(`Delete "${activeDoc.title}"? This cannot be undone.`)) return;

    setIsDeleting(true);
    try {
      await deleteDocument(activeDoc.document_id);
      setDocuments(current =>
        current.filter(doc => doc.document_id !== activeDoc.document_id),
      );
      setActiveId(null);
    } catch (error) {
      window.alert(error.message);
    } finally {
      setIsDeleting(false);
    }
  };

  const handleAsk = async event => {
    event.preventDefault();
    const query = askQuery.trim();
    if (!query) {
      setAskError('Type a question first.');
      return;
    }

    setIsAsking(true);
    setAskError('');
    setAskResult(null);
    try {
      setAskResult(await queryDocument(activeDoc.document_id, query));
    } catch (error) {
      setAskError(error.message);
    } finally {
      setIsAsking(false);
    }
  };

  const handleSearch = async event => {
    event.preventDefault();
    const query = searchQuery.trim();
    if (!query) {
      setSearchError('Type something to search for.');
      return;
    }

    setIsSearching(true);
    setSearchError('');
    setSearchResults(null);
    try {
      const data = await searchInDocument(activeDoc.document_id, query);
      setSearchResults(data.results);
    } catch (error) {
      setSearchError(error.message);
    } finally {
      setIsSearching(false);
    }
  };

  return (
    <section className={styles.rag}>
      <div className={styles.rag__intro}>
        <p className={styles.rag__eyebrow}>Knowledge base</p>
        <h1 className={styles.rag__title}>Ask your documents</h1>
        <p className={styles.rag__description}>
          Upload a PDF, then ask questions, search it, or preview it. Answers
          come only from that document, with numbered citations.
        </p>
      </div>

      <div className={styles.rag__grid}>
        <aside className={styles.rag__card}>
          <input
            ref={fileInputRef}
            type='file'
            accept='application/pdf'
            className={styles.rag__hiddenInput}
            onChange={handleFileChosen}
          />
          <button
            type='button'
            className={styles.rag__primaryButton}
            onClick={() => fileInputRef.current?.click()}
            disabled={isUploading}
          >
            {isUploading ? (
              <Loader2 size={16} className={styles.rag__spin} aria-hidden='true' />
            ) : (
              <Upload size={16} aria-hidden='true' />
            )}
            {isUploading ? 'Reading and indexing…' : 'Upload PDF'}
          </button>
          <p className={styles.rag__hint}>PDF only, up to 10 MB.</p>
          {uploadError && (
            <p className={styles.rag__error} role='alert'>{uploadError}</p>
          )}

          <h2 className={styles.rag__sectionTitle}>My documents</h2>

          {isLoading ? (
            <div className={`${styles.pageStates__message} ${styles['pageStates__message--loading']}`}>
              Loading documents…
            </div>
          ) : listError ? (
            <div className={`${styles.pageStates__message} ${styles['pageStates__message--error']}`}>
              {listError}
            </div>
          ) : documents.length === 0 ? (
            <div className={`${styles.pageStates__message} ${styles['pageStates__message--empty']}`}>
              No documents yet. Upload your first PDF above.
            </div>
          ) : (
            <ul className={styles.rag__list}>
              {documents.map(doc => (
                <li key={doc.document_id}>
                  <button
                    type='button'
                    className={`${styles.rag__item} ${doc.document_id === activeId ? styles['rag__item--active'] : ''
                      }`}
                    onClick={() => selectDocument(doc)}
                    aria-current={doc.document_id === activeId}
                  >
                    <FileText size={18} aria-hidden='true' />
                    <span className={styles.rag__itemText}>
                      <span className={styles.rag__itemTitle}>{doc.title}</span>
                      <span className={styles.rag__itemMeta}>
                        {formatSize(doc.byte_size)} ·{' '}
                        {new Date(doc.created_at).toLocaleDateString()}
                      </span>
                    </span>
                    <span className={`${styles.rag__status} ${styles[`rag__status--${doc.status}`]}`}>
                      {doc.status}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </aside>

        <div className={styles.rag__card}>
          {!activeDoc ? (
            <div className={styles.pageStates__panel}>
              <p>Select a document on the left, or upload a new PDF.</p>
            </div>
          ) : (
            <>
              <header className={styles.rag__docHeader}>
                <div className={styles.rag__docHeading}>
                  <h2 className={styles.rag__docTitle}>{activeDoc.title}</h2>
                  <span className={`${styles.rag__status} ${styles[`rag__status--${activeDoc.status}`]}`}>
                    {activeDoc.status}
                  </span>
                </div>
                <button
                  type='button'
                  className={styles.rag__deleteButton}
                  onClick={handleDelete}
                  disabled={isDeleting}
                >
                  <Trash2 size={16} aria-hidden='true' />
                  {isDeleting ? 'Deleting…' : 'Delete'}
                </button>
              </header>

              {activeDoc.status === 'processing' && (
                <div className={`${styles.pageStates__message} ${styles['pageStates__message--loading']}`}>
                  <Loader2 size={18} className={styles.rag__spin} aria-hidden='true' />{' '}
                  This document is still being processed. It will be ready shortly.
                </div>
              )}

              {activeDoc.status === 'failed' && (
                <div className={`${styles.pageStates__message} ${styles['pageStates__message--error']}`}>
                  Processing failed: {activeDoc.error_message || 'unknown error'}.
                  Delete it and try uploading again.
                </div>
              )}

              {activeDoc.status === 'ready' && (
                <>
                  <div className={styles.rag__tabs} role='tablist'>
                    {TABS.map(item => {
                      const TabIcon = item.icon;
                      return (
                        <button
                          key={item.id}
                          type='button'
                          role='tab'
                          aria-selected={tab === item.id}
                          className={`${styles.rag__tab} ${tab === item.id ? styles['rag__tab--active'] : ''}`}
                          onClick={() => setTab(item.id)}
                        >
                          <TabIcon size={16} aria-hidden='true' />
                          {item.label}
                        </button>
                      );
                    })}
                  </div>

                  {tab === 'ask' && (
                    <div className={styles.rag__panel} role='tabpanel'>
                      <form className={styles.rag__form} onSubmit={handleAsk}>
                        <textarea
                          className={styles.rag__textarea}
                          rows={3}
                          placeholder='e.g. What is the main topic of this document?'
                          value={askQuery}
                          onChange={event => {
                            setAskQuery(event.target.value);
                            setAskError('');
                          }}
                          disabled={isAsking}
                        />
                        <button className={styles.rag__primaryButton} type='submit' disabled={isAsking}>
                          {isAsking ? (
                            <Loader2 size={16} className={styles.rag__spin} aria-hidden='true' />
                          ) : (
                            <Send size={16} aria-hidden='true' />
                          )}
                          {isAsking ? 'Thinking…' : 'Ask'}
                        </button>
                        {askError && <p className={styles.rag__error} role='alert'>{askError}</p>}
                      </form>

                      {askResult && (
                        <div className={styles.rag__answer}>
                          <RagAnswerBody>{askResult.answer}</RagAnswerBody>
                          {askResult.citations?.length > 0 && (
                            <ul className={styles.rag__citations}>
                              {askResult.citations.map(citation => (
                                <li key={citation.ref} className={styles.rag__citation}>
                                  [{citation.ref}] Chunk {citation.chunkIndex + 1}
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {tab === 'search' && (
                    <div className={styles.rag__panel} role='tabpanel'>
                      <form className={styles.rag__searchForm} onSubmit={handleSearch}>
                        <input
                          className={styles.rag__input}
                          type='search'
                          placeholder='Search inside this PDF…'
                          value={searchQuery}
                          onChange={event => {
                            setSearchQuery(event.target.value);
                            setSearchError('');
                          }}
                          disabled={isSearching}
                        />
                        <button className={styles.rag__primaryButton} type='submit' disabled={isSearching}>
                          <Search size={16} aria-hidden='true' />
                          {isSearching ? 'Searching…' : 'Search'}
                        </button>
                      </form>
                      {searchError && <p className={styles.rag__error} role='alert'>{searchError}</p>}

                      {searchResults &&
                        (searchResults.length === 0 ? (
                          <div className={`${styles.pageStates__message} ${styles['pageStates__message--empty']}`}>
                            No matching passages in this document.
                          </div>
                        ) : (
                          <ol className={styles.rag__results}>
                            {searchResults.map(result => (
                              <li key={result.chunkId} className={styles.rag__result}>
                                <div className={styles.rag__resultMeta}>
                                  <span>Chunk {result.chunkIndex + 1}</span>
                                  <span className={styles.rag__score}>
                                    {Math.round(result.score * 100)}% match
                                  </span>
                                </div>
                                <p className={styles.rag__excerpt}>{result.excerpt}</p>
                              </li>
                            ))}
                          </ol>
                        ))}
                    </div>
                  )}

                  {tab === 'preview' && (
                    <div className={styles.rag__panel} role='tabpanel'>
                      {isPdfLoading && (
                        <div className={`${styles.pageStates__message} ${styles['pageStates__message--loading']}`}>
                          Loading preview…
                        </div>
                      )}
                      {pdfError && (
                        <div className={`${styles.pageStates__message} ${styles['pageStates__message--error']}`}>
                          {pdfError}
                        </div>
                      )}
                      {pdfUrl && (
                        <iframe
                          className={styles.rag__preview}
                          src={pdfUrl}
                          title={`Preview of ${activeDoc.title}`}
                        />
                      )}
                    </div>
                  )}
                </>
              )}
            </>
          )}
        </div>
      </div>
    </section>
  );
}
