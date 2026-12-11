import { LayoutDashboard, Users, ShieldCheck, Clock, BookOpen, Activity } from 'lucide-react';

/**
 * Admin pages: path → sidebar label, top-bar title and subtitle.
 * Kept out of AdminLayout.jsx so that file only exports a component (fast refresh).
 * Add a row here AND a <Route> in App.jsx when you create a new admin page.
 */
export const ADMIN_PAGES = [
    { path: '/admin', end: true, icon: LayoutDashboard, label: 'Overview', subtitle: 'Forum activity, unanswered questions, and recent sign-ups' },
    { path: '/admin/users', icon: Users, label: 'Users', subtitle: 'Manage bootcamp students, mentors, and Telegram connections' },
    { path: '/admin/moderation', icon: ShieldCheck, label: 'Moderation', subtitle: 'Review recent questions and answers across the forum' },
    { path: '/admin/stuck', icon: Clock, label: 'Stuck questions', subtitle: 'Questions waiting for a mentor or AI-assisted answer' },
    { path: '/admin/knowledge-base', icon: BookOpen, label: 'Knowledge base', subtitle: 'RAG reference PDFs indexed for AI answers' },
    { path: '/admin/health', icon: Activity, label: 'System health', subtitle: 'Live status of API, database, AI models, and notification channels' },
];
