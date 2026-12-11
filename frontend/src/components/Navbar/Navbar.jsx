import { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Search, LogOut, Sparkles } from 'lucide-react';
import styles from './Navbar.module.css';

/**
 * Top bar: page title, debounced text search → `/dashboard?q=…`, optional AI semantic search.
 * Search state is driven by the URL on the dashboard so bookmarks and refresh keep context.
 */

const readSearch = (queryString) => new URLSearchParams(queryString).get('search') || '';


const buildDashboardUrl = (currentQueryString, text, mode) => {
  const params = new URLSearchParams(currentQueryString);
  const clean = text.trim();

  if (clean) params.set('search', clean);
  else params.delete('search');

  if (mode === 'ai') params.set('mode', 'ai');
  else if (mode === 'keyword' || !clean) params.delete('mode');

  const qs = params.toString();
  return `/dashboard${qs ? `?${qs}` : ''}`;


}


export default function Navbar({ title, subtitle, user, onLogout }) {
  const navigate = useNavigate();
  const location = useLocation();

  // Initialize searchTerm from URL if we are already on the dashboard
  const onDashboard = location.pathname === '/dashboard';
  const currentQuery = onDashboard ? location.search : '';

  // Fill the input from the URL (?search=) when on the dashboard
  const [searchTerm, setSearchTerm] = useState(() => readSearch(currentQuery));

  // Keep the input in sync if the URL changes (e.g. the Dashboard "Clear" button).
  // Done while rendering (React's "adjust state when a value changes" pattern)
  // instead of in an effect, so there is no extra render with stale text.
  const [syncedQuery, setSyncedQuery] = useState(currentQuery);
  if (syncedQuery !== currentQuery) {
    setSyncedQuery(currentQuery);
    setSearchTerm(readSearch(currentQuery));
  }

  // Debounced search: 500 ms after typing stops, update ?search= on the dashboard
  useEffect(() => {
    if (searchTerm.trim() === readSearch(currentQuery).trim()) return; // nothing changed
    if (!onDashboard && !searchTerm.trim()) return; // empty box on another page: stay there

    const timer = setTimeout(() => {
      navigate(buildDashboardUrl(currentQuery, searchTerm), { replace: onDashboard });
    }, 500);
    return () => clearTimeout(timer);
  }, [searchTerm, currentQuery, onDashboard, navigate]);

  // "AI Search" button: same text, but switch the Dashboard to AI similarity mode
  const handleSemanticSearch = (e) => {
    e.preventDefault();
    if (searchTerm.trim().length >= 5) {
      navigate(buildDashboardUrl(currentQuery, searchTerm, 'ai'));
    }
  };

  // Enter key: search right away (keeps the current keyword/AI mode)
  const handleSearchSubmit = (e) => {
    e.preventDefault();
    if (searchTerm.trim()) {
      navigate(buildDashboardUrl(currentQuery, searchTerm));
    }
  };

  return (
    <header className={styles.navbar}>
      <div className={styles.navbar__titleBlock}>
        <h2 className={styles.navbar__pageTitle}>{title}</h2>
        {subtitle ? (
          <p className={styles.navbar__pageSubtitle}>{subtitle}</p>
        ) : null}
      </div>

      <form className={styles.navbar__search} onSubmit={handleSearchSubmit}>
        <div className={styles['navbar__search-icon']}>
          <Search size={16} />
        </div>
        <input
          id='search'
          type='text'
          value={searchTerm}
          onChange={e => setSearchTerm(e.target.value)}
          placeholder='Search questions by keyword…'
          className={styles['navbar__search-input']}
          aria-label='Search questions by keyword'
        />
        {searchTerm.trim().length >= 5 && (
          <button
            type='button'
            onClick={handleSemanticSearch}
            className={styles['navbar__semantic-button']}
            title='Use AI Semantic Search'
          >
            <Sparkles size={14} />
            <span className={styles['navbar__semantic-text']}>AI Search</span>
          </button>
        )}
      </form>

      <div className={styles.navbar__actions}>
        <div className={styles.navbar__user}>
          <span className={styles['navbar__user-name']}>
            {user ? `${user.firstName} ${user.lastName}` : 'Guest'}
          </span>
          <div className={styles['navbar__user-avatar']}>
            <img
              src={
                user?.avatar ||
                `https://ui-avatars.com/api/?name=${user?.firstName || 'User'
                }+${user?.lastName || ''}&background=random`
              }
              alt='avatar'
              referrerPolicy='no-referrer'
            />
          </div>
        </div>
        {user && (
          <button
            type='button'
            className={styles.navbar__logout}
            onClick={onLogout}
            aria-label='Logout'
            title='Logout'
          >
            <LogOut size={20} />
          </button>
        )}
      </div>
    </header>
  );
}
