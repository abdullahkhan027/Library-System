import React, { useState, useEffect } from 'react';
import { MemoryRouter, Routes, Route, useNavigate, useLocation } from 'react-router-dom';
import { PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import BooksPage from './pages/BooksPage';
import StudentsPage from './pages/StudentsPage';
import SettingsPage from './pages/SettingsPage';
import BackupPage from './pages/BackupPage';
import AlmariPage from './pages/AlmariPage';
import LoginPage from './pages/LoginPage';
import IssuesPage from './pages/IssuesPage';
import CategoriesPage from './pages/CategoriesPage';
import NamesPage from './pages/NamesPage';
import { motion, AnimatePresence } from 'framer-motion';
import { Book as BookIcon, LayoutDashboard, Users, Settings as SettingsIcon, Database, Archive, LogOut, BookOpen, Layers, BookMarked, Bell, AlertTriangle, Clock, Search, ChevronDown, Check } from 'lucide-react';
import { api, setUnauthorizedHandler } from './httpClient';
import { useSettingsStore } from './stores/settingsStore';
import { useLibraryStore } from './stores/libraryStore';
import { LibraryModal } from './components/LibraryModal';
import { Toaster } from './components/Toast';
import { Bi } from './components/Bilingual';
import type { DashboardStats, DashboardNotification } from '../shared/types';
import { formatRelative } from '../shared/utils';

const CHART_COLORS = ['#10b981', '#3b82f6', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4', '#ec4899', '#84cc16', '#f97316', '#6366f1'];

// ==============================
// Spec counter card: English label
// ==============================
const StatCard = ({ en, value, tone, valueTone = '' }: {
  ur: string; en: string; value?: number; tone: string; valueTone?: string;
}) => (
  <div className={`glass-panel p-5 border-l-4 ${tone}`}>
    <h3 className="text-text-secondary text-xs tracking-wider uppercase">{en}</h3>
    <p className={`text-4xl font-bold mt-2 tabular-nums ${valueTone}`}>{value ?? 0}</p>
  </div>
);

// ==============================
// Dashboard Component
// ==============================
const Dashboard = () => {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [notifications, setNotifications] = useState<DashboardNotification[]>([]);
  const [quickSearch, setQuickSearch] = useState('');
  const navigate = useNavigate();
  const notificationsEnabled = useSettingsStore(s => s.settings.enable_notification) !== '0';

  // Spec req 14: quick search from the dashboard jumps straight to the book list
  const runQuickSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = quickSearch.trim();
    if (q) navigate('/books', { state: { q } });
  };

  useEffect(() => {
    api.getDashboardStats().then(res => {
      if (res.success && res.data) setStats(res.data as DashboardStats);
      setLoading(false);
    });
  }, []);

  // Spec: notifications are hidden entirely when enable_notification is off
  useEffect(() => {
    if (!notificationsEnabled) { setNotifications([]); return; }
    let cancelled = false;
    api.getDashboardNotifications().then(res => {
      if (!cancelled && res.success && res.data) setNotifications(res.data as DashboardNotification[]);
    });
    return () => { cancelled = true; };
  }, [notificationsEnabled]);

  if (loading) return (
    <div className="p-8 flex items-center justify-center h-full">
      <div className="text-text-secondary text-lg animate-pulse">Loading dashboard...</div>
    </div>
  );

  return (
    <div className="p-8 h-full overflow-y-auto space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-primary flex items-center gap-2">
          <LayoutDashboard className="w-8 h-8" />
          <Bi ur="ڈیش بورڈ" en="Dashboard" />
        </h1>
        <p className="text-text-secondary mt-1">
          <Bi ur="لائبریری کی زندہ تصویر" en="Live overview of your library inventory" />
        </p>
      </div>

      {/* Spec req 14: quick search → book list */}
      <form onSubmit={runQuickSearch} className="flex gap-3 items-center">
        <div className="relative flex-1 max-w-xl">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary" />
          <input
            className="input-field pl-9"
            placeholder="Search by title, author or serial number"
            value={quickSearch}
            onChange={e => setQuickSearch(e.target.value)}
          />
        </div>
        <button type="submit" disabled={!quickSearch.trim()} className="btn-primary flex items-center gap-2 disabled:opacity-50">
          <Search className="w-4 h-4" />
          <Bi ur="تلاش کریں" en="Search" />
        </button>
      </form>

      {/* Spec counters */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatCard ur="کل کتب" en="Total Books" value={stats?.totalBooks} tone="border-l-primary" />
        <StatCard ur="کل نسخے" en="Total Copies" value={stats?.totalCopies} tone="border-l-teal-500" valueTone="text-teal-500" />
        <StatCard ur="کل جلدیں" en="Total Volumes" value={stats?.totalVolumes} tone="border-l-purple-500" valueTone="text-purple-500" />
        <StatCard ur="فی الحال ادا شدہ" en="Currently Issued" value={stats?.issuedCurrently} tone="border-l-blue-500" valueTone="text-blue-500" />
        <StatCard ur="دستیاب" en="Available" value={stats?.availableCopies} tone="border-l-emerald-500" valueTone="text-emerald-500" />
        <StatCard ur="تاخیر شدہ" en="Overdue" value={stats?.overdueBooks} tone="border-l-orange-500" valueTone="text-orange-500" />
        <StatCard ur="آج کی ادائیشیں" en="Issued Today" value={stats?.issuedToday} tone="border-l-cyan-500" valueTone="text-cyan-500" />
        <StatCard ur="آج کی واپسیاں" en="Returned Today" value={stats?.booksReturnedToday} tone="border-l-green-500" valueTone="text-green-500" />
      </div>

      {/* Secondary counters */}
      <div className="flex flex-wrap gap-3">
        <span className="glass-panel px-4 py-2 text-sm text-text-secondary flex items-center gap-2">
          <Users className="w-4 h-4 text-purple-500" />
          Members
          <b className="text-text-primary tabular-nums">{stats?.totalStudents ?? 0}</b>
        </span>
        <span className="glass-panel px-4 py-2 text-sm text-text-secondary flex items-center gap-2">
          <Archive className="w-4 h-4 text-amber-500" />
          Almaris
          <b className="text-text-primary tabular-nums">{stats?.totalAlmari ?? 0}</b>
        </span>
        <span className="glass-panel px-4 py-2 text-sm text-text-secondary flex items-center gap-2">
          <Layers className="w-4 h-4 text-cyan-500" />
          Racks
          <b className="text-text-primary tabular-nums">{stats?.totalRacks ?? 0}</b>
        </span>
      </div>

      {/* Notifications (spec toggle: enable_notification) */}
      {notificationsEnabled && notifications.length > 0 && (
        <div className="glass-panel p-5 border-l-4 border-l-orange-500">
          <h2 className="text-lg font-semibold text-primary flex items-center gap-2 mb-3">
            <Bell className="w-5 h-5 text-orange-500" />
            <Bi ur="اطلاعات" en="Notifications" />
            <span className="text-sm font-normal text-text-secondary">({notifications.length})</span>
          </h2>
          <ul className="divide-y divide-border">
            {notifications.map(n => (
              <li key={n.issue_id} className="py-2.5 flex items-start gap-3">
                {n.type === 'overdue'
                  ? <AlertTriangle className="w-4 h-4 text-red-500 mt-0.5 shrink-0" />
                  : <Clock className="w-4 h-4 text-amber-500 mt-0.5 shrink-0" />}
                <div className="min-w-0 flex-1">
                  <div className="text-sm text-text-primary font-medium truncate">{n.book_title}</div>
                  <div className="text-xs text-text-secondary truncate">
                    {n.member_name}{n.member_number ? ` • ${n.member_number}` : ''} • {n.due_date}
                  </div>
                </div>
                <span className={`text-xs px-2 py-0.5 rounded-full border shrink-0 font-medium
                  ${n.type === 'overdue'
                    ? 'bg-red-500/10 text-red-500 border-red-500/20'
                    : 'bg-amber-500/10 text-amber-500 border-amber-500/20'}`}>
                  {n.type === 'overdue'
                    ? `Overdue by ${n.days} days`
                    : 'Due soon'}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Charts Row */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Category Distribution Pie */}
        <div className="glass-panel p-6">
          <h2 className="text-lg font-semibold mb-4 text-primary"><Bi ur="کیٹگری کے حساب سے کتب" en="Books by Category" /></h2>
          {stats?.categoryDistribution && stats.categoryDistribution.length > 0 ? (
            <div className="flex items-center gap-4">
              <ResponsiveContainer width="60%" height={260}>
                <PieChart>
                  <Pie
                    data={stats.categoryDistribution}
                    cx="50%"
                    cy="50%"
                    innerRadius={60}
                    outerRadius={100}
                    paddingAngle={2}
                    dataKey="count"
                    nameKey="name"
                  >
                    {stats.categoryDistribution.map((_: any, i: number) => (
                      <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{ background: '#1e293b', border: '1px solid #334155', borderRadius: '8px' }}
                    itemStyle={{ color: '#e2e8f0' }}
                  />
                </PieChart>
              </ResponsiveContainer>
              <div className="flex-1 space-y-2">
                {stats.categoryDistribution.slice(0, 8).map((item: any, i: number) => (
                  <div key={item.name} className="flex items-center gap-2 text-sm">
                    <span className="w-3 h-3 rounded-sm shrink-0" style={{ backgroundColor: CHART_COLORS[i % CHART_COLORS.length] }} />
                    <span className="text-text-secondary truncate">{item.name}</span>
                    <span className="ml-auto font-medium">{item.count}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <p className="text-text-secondary text-sm"><Bi ur="کوئی کیٹگری دستیاب نہیں" en="No category data available." /></p>
          )}
        </div>

        {/* Monthly Trends Bar */}
        <div className="glass-panel p-6">
          <h2 className="text-lg font-semibold mb-4 text-primary"><Bi ur="ماہانہ سرگرمی" en="Monthly Activity" /></h2>
          {stats?.monthlyIssues && stats.monthlyIssues.length > 0 ? (
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={stats.monthlyIssues}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                <XAxis dataKey="month" tick={{ fill: '#94a3b8', fontSize: 12 }} />
                <YAxis tick={{ fill: '#94a3b8', fontSize: 12 }} />
                <Tooltip
                  contentStyle={{ background: '#1e293b', border: '1px solid #334155', borderRadius: '8px' }}
                  labelStyle={{ color: '#e2e8f0' }}
                />
                <Bar dataKey="issues" name="Issues" fill="#10b981" radius={[4, 4, 0, 0]} />
                <Bar dataKey="returns" name="Returns" fill="#3b82f6" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <p className="text-text-secondary text-sm"><Bi ur="ابھی کوئی ماہانہ سرگرمی نہیں" en="No monthly activity data yet." /></p>
          )}
        </div>
      </div>

      {/* Recent Activity */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {stats?.recentlyAddedBooks && stats.recentlyAddedBooks.length > 0 && (
          <div className="glass-panel p-6">
            <h2 className="text-lg font-semibold mb-4 text-primary"><Bi ur="حالیہ شامل شدہ کتب" en="Recently Added Books" /></h2>
            <div className="divide-y divide-border">
              {(stats.recentlyAddedBooks as any[]).map((book: any) => (
                <div key={book.id} className="py-3 flex items-center justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="font-medium text-text-primary truncate">{book.title}</div>
                    <div className="text-sm text-text-secondary truncate">{book.author || 'Unknown'} • {book.accession_number}</div>
                  </div>
                  <span className={`text-xs px-2 py-1 rounded-full border font-medium shrink-0
                    ${book.status === 'available' ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20' :
                      book.status === 'issued' ? 'bg-blue-500/10 text-blue-500 border-blue-500/20' :
                      'bg-red-500/10 text-red-500 border-red-500/20'}`}>
                    {book.status?.toUpperCase()}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
        {stats?.recentlyIssuedBooks && stats.recentlyIssuedBooks.length > 0 && (
          <div className="glass-panel p-6">
            <h2 className="text-lg font-semibold mb-4 text-primary"><Bi ur="حالیہ ادائیشیں" en="Recent Issues" /></h2>
            <div className="divide-y divide-border">
              {(stats.recentlyIssuedBooks as any[]).map((issue: any) => (
                <div key={issue.id} className="py-3">
                  <div className="font-medium text-text-primary truncate">{issue.book_title}</div>
                  <div className="text-sm text-text-secondary truncate">
                    {issue.student_name} • {formatRelative(issue.issue_date)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

// ==============================
// Sidebar Component
// ==============================
const Sidebar = ({ user, onManageLibraries }: { user: any; onManageLibraries: () => void }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const settingsName = useSettingsStore(s => s.settings.library_name);
  const { libraries, activeId, selectLibrary } = useLibraryStore();
  const [menuOpen, setMenuOpen] = useState(false);
  const isAdmin = user?.role === 'admin';
  const activeLibrary = libraries.find(l => l.id === activeId);
  const displayName = activeLibrary?.name || settingsName || 'Library System';

  const navItems = [
    { path: '/', label: 'Dashboard', icon: LayoutDashboard },
    { path: '/books', label: 'Books', icon: BookIcon },
    { path: '/categories', label: 'Categories', icon: Layers },
    { path: '/names', label: 'Saved Names', icon: BookMarked },
    { path: '/almari', label: 'Almari & Racks', icon: Archive },
    { path: '/students', label: 'Students', icon: Users },
    { path: '/issues', label: 'Circulation', icon: BookOpen },
    { path: '/backup', label: 'Backups', icon: Database },
    { path: '/settings', label: 'Settings', icon: SettingsIcon },
  ];

  return (
    <div className="w-64 glass-panel border-r border-y-0 border-l-0 rounded-none flex flex-col z-10">
      <div className="p-4 relative">
        <button
          onClick={() => setMenuOpen(v => !v)}
          title="Switch library"
          className="w-full flex items-center gap-3 p-2 rounded-lg hover:bg-surface-hover transition-colors text-left"
        >
          <div className="w-8 h-8 bg-primary rounded flex items-center justify-center text-white shrink-0">
            <BookIcon className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="font-bold text-sm truncate">{displayName}</div>
            <div className="text-[10px] text-text-secondary flex items-center gap-0.5">
              <Bi ur="کتب خانہ تبدیل کریں" en="Switch library" />
              <ChevronDown className="w-3 h-3" />
            </div>
          </div>
        </button>
        {menuOpen && (
          <>
            <div className="fixed inset-0 z-10" onClick={() => setMenuOpen(false)} />
            <div className="absolute left-4 right-4 top-full -mt-1 z-20 bg-surface border border-border rounded-lg shadow-xl overflow-hidden">
              {libraries.map(lib => (
                <button
                  key={lib.id}
                  onClick={() => { setMenuOpen(false); selectLibrary(lib.id); }}
                  className="flex items-center gap-2 w-full px-3 py-2 text-sm text-text-primary hover:bg-surface-hover transition-colors text-left"
                >
                  {lib.id === activeId
                    ? <Check className="w-4 h-4 text-primary shrink-0" />
                    : <span className="w-4 shrink-0" />}
                  <span className="truncate">{lib.name}</span>
                </button>
              ))}
              {isAdmin && (
                <button
                  onClick={() => { setMenuOpen(false); onManageLibraries(); }}
                  className="flex items-center gap-2 w-full px-3 py-2 text-sm text-primary hover:bg-surface-hover border-t border-border transition-colors text-left"
                >
                  <SettingsIcon className="w-4 h-4 shrink-0" />
                  <Bi ur="کتب خانے کا انتظام" en="Manage Libraries…" />
                </button>
              )}
            </div>
          </>
        )}
      </div>
      <nav className="flex-1 px-4 space-y-1 mt-2">
        {navItems.map(item => (
          <button
            key={item.path}
            onClick={() => navigate(item.path)}
            className={`w-full ${location.pathname === item.path ? 'nav-item active' : 'nav-item'}`}
          >
            <item.icon className="w-5 h-5" />
            <span className="ml-3">{item.label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
};

// ==============================
// Main Layout
// ==============================
const MainLayout = ({ children, user, onLogout }: { children: React.ReactNode; user: any; onLogout: () => void }) => {
  const location = useLocation();
  const [libraryModalOpen, setLibraryModalOpen] = useState(false);
  return (
    <div className="flex h-screen overflow-hidden">
      <Sidebar user={user} onManageLibraries={() => setLibraryModalOpen(true)} />
      <LibraryModal isOpen={libraryModalOpen} onClose={() => setLibraryModalOpen(false)} />
      <div className="flex-1 flex flex-col overflow-hidden">
        <header className="h-16 glass-panel border-b border-x-0 border-t-0 rounded-none flex items-center px-6 justify-between z-10">
          <div className="flex-1"></div>
          <div className="flex items-center gap-4">
            <span className="text-sm font-medium">{user?.full_name || user?.username || 'User'}</span>
            <div className="w-8 h-8 rounded-full bg-primary/20 text-primary flex items-center justify-center font-bold uppercase">
              {(user?.full_name || user?.username || 'U')[0]}
            </div>
            <button
              id="logout-btn"
              onClick={onLogout}
              title="Logout"
              className="flex items-center gap-2 px-3 py-1.5 text-sm rounded-lg hover:bg-red-500/10 hover:text-red-500 text-text-secondary transition-colors border border-transparent hover:border-red-500/20"
            >
              <LogOut className="w-4 h-4" />
              Logout
            </button>
          </div>
        </header>
        <main className="flex-1 overflow-y-auto bg-background/50 relative">
          <AnimatePresence mode="wait">
            <motion.div
              key={location.pathname}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.2 }}
            >
              {children}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
    </div>
  );
};

// ==============================
// Authenticated Routes
// ==============================
function AppRoutes({ user, onLogout }: { user: any; onLogout: () => void }) {
  return (
    <Routes>
      <Route path="/" element={<MainLayout user={user} onLogout={onLogout}><Dashboard /></MainLayout>} />
      <Route path="/books" element={<MainLayout user={user} onLogout={onLogout}><BooksPage /></MainLayout>} />
      <Route path="/categories" element={<MainLayout user={user} onLogout={onLogout}><CategoriesPage /></MainLayout>} />
      <Route path="/names" element={<MainLayout user={user} onLogout={onLogout}><NamesPage /></MainLayout>} />
      <Route path="/almari" element={<MainLayout user={user} onLogout={onLogout}><AlmariPage /></MainLayout>} />
      <Route path="/students" element={<MainLayout user={user} onLogout={onLogout}><StudentsPage /></MainLayout>} />
      <Route path="/issues" element={<MainLayout user={user} onLogout={onLogout}><IssuesPage /></MainLayout>} />
      <Route path="/backup" element={<MainLayout user={user} onLogout={onLogout}><BackupPage /></MainLayout>} />
      <Route path="/settings" element={<MainLayout user={user} onLogout={onLogout}><SettingsPage /></MainLayout>} />
    </Routes>
  );
}

// ==============================
// App Root — Auth Gate
// ==============================
export default function App() {
  const [user, setUser] = useState<any>(null);
  const [checking, setChecking] = useState(true);
  const libraryName = useSettingsStore(s => s.settings.library_name);

  useEffect(() => {
    document.title = libraryName ? `${libraryName} - Library Management` : 'Library System';
  }, [libraryName]);

  // Expired/invalid token → drop back to the login screen
  useEffect(() => {
    setUnauthorizedHandler(() => setUser(null));
    return () => setUnauthorizedHandler(null);
  }, []);

  // Check for an existing server-side session on first load
  useEffect(() => {
    api.getSession().then(async res => {
      if (res.success && res.data) {
        setUser((res.data as any).user);
        // Resolve/validate the selected library before any page fetches data
        await useLibraryStore.getState().fetchLibraries();
        useSettingsStore.getState().fetchSettings();
      }
      setChecking(false);
    });
  }, []);

  const handleLoginSuccess = async (loggedInUser: any) => {
    setUser(loggedInUser);
    // Resolve/validate the selected library before any page fetches data
    await useLibraryStore.getState().fetchLibraries();
    useSettingsStore.getState().fetchSettings();
  };

  const handleLogout = async () => {
    await api.logout();
    setUser(null);
  };

  if (checking) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-text-secondary animate-pulse text-lg">Loading...</div>
      </div>
    );
  }

  if (!user) {
    return <LoginPage onLoginSuccess={handleLoginSuccess} />;
  }

  return (
    <MemoryRouter>
      <AppRoutes user={user} onLogout={handleLogout} />
      <Toaster />
    </MemoryRouter>
  );
}
