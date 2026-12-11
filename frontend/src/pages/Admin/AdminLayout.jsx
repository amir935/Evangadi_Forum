import { NavLink, Navigate, Outlet, useLocation, Link } from 'react-router-dom';
import { ArrowLeft, LogOut, MessageSquare } from 'lucide-react';
import { useAuth } from '../../contexts/useAuth.js';
import { useAsync } from '../../lib/useAsync.js';
import { checkAdmin } from '../../services/admin/admin.service.js';
import { getErrorMessage } from '../../lib/errors.js';
import { ErrorState } from '../../components/States/States.jsx';
import Avatar from '../../components/Avatar/Avatar.jsx';
import { ADMIN_PAGES } from './adminPages.js';
import styles from './AdminLayout.module.css';

/**
 * Shell for every /admin page. The server is asked "am I an admin?" first
 * (GET /api/admin/me); non-admins are sent back to the forum. The server also
 * re-checks on every admin request, so hiding this page is not the only guard.
 */
export default function AdminLayout() {
    const { user, logout } = useAuth();
    const location = useLocation();
    const access = useAsync(checkAdmin, 'admin-access');

    if (access.status === 'loading') {
        return (
            <div className={styles.center} role="status">
                <div className={styles.spinner} aria-hidden />
                <span>Checking admin access…</span>
            </div>
        );
    }

    if (access.status === 'error') {
        if (access.error?.response?.status === 403) return <Navigate to="/dashboard" replace />;
        return (
            <div className={styles.center}>
                <ErrorState
                    title="Could not open the admin console"
                    message={getErrorMessage(access.error)}
                    onRetry={access.reload}
                />
            </div>
        );
    }

    const page =
        [...ADMIN_PAGES].reverse().find((p) => location.pathname.startsWith(p.path)) ?? ADMIN_PAGES[0];

    return (
        <div className={styles.shell}>
            <aside className={styles.sidebar}>
                <Link to="/admin" className={styles.brand}>
                    <span className={styles.logo} aria-hidden>
                        <MessageSquare size={18} />
                    </span>
                    <span>
                        <strong>Evangadi Forum</strong>
                        <small>Learn together. Ask with context.</small>
                    </span>
                </Link>

                <nav className={styles.nav} aria-label="Admin navigation">
                    <p className={styles.navLabel}>Admin</p>
                    {ADMIN_PAGES.map(({ path, end, icon: Icon, label }) => (
                        <NavLink
                            key={path}
                            to={path}
                            end={end}
                            className={({ isActive }) => `${styles.navLink} ${isActive ? styles.navLinkActive : ''}`}
                        >
                            <Icon size={17} />
                            <span>{label}</span>
                        </NavLink>
                    ))}
                </nav>

                <div className={styles.sidebarFooter}>
                    <Link to="/dashboard" className={styles.back}>
                        <ArrowLeft size={14} /> Back to forum
                    </Link>
                    <div className={styles.me}>
                        <Avatar person={user} size={34} />
                        <div className={styles.meText}>
                            <span className={styles.meName}>
                                {user?.firstName} {user?.lastName}
                                <span className={styles.adminBadge}>Admin</span>
                            </span>
                            <span className={styles.meEmail}>{user?.email}</span>
                        </div>
                    </div>
                    <button type="button" className={styles.logout} onClick={logout}>
                        <LogOut size={14} /> Logout
                    </button>
                </div>
            </aside>

            <div className={styles.content}>
                <header className={styles.topbar}>
                    <div>
                        <h1 className={styles.title}>{page.label}</h1>
                        <p className={styles.subtitle}>{page.subtitle}</p>
                    </div>
                    <div className={styles.topUser}>
                        <span>
                            {user?.firstName} {user?.lastName}
                        </span>
                        <Avatar person={user} size={32} />
                    </div>
                </header>
                <main className={styles.main}>
                    <Outlet />
                </main>
            </div>
        </div>
    );
}
