import React, { useState, useEffect } from 'react';
import axios from 'axios';
import {
  ShieldCheck,
  LayoutDashboard,
  Activity,
  Users,
  LogOut,
  Menu,
  X,
  Radio,
  AlertTriangle,
  Cpu,
  Clock,
  Zap,
  Server,
  Megaphone,
  Send,
  Trash2,
} from 'lucide-react';
import { AdminAuthProvider, useAdminAuth } from './context/AdminAuthContext.jsx';
import { ToastProvider, useToast } from './context/ToastContext.jsx';
import AdminLogin from './pages/AdminLogin.jsx';
import AdminUsers from './pages/AdminUsers.jsx';
import AdminMonitors from './pages/AdminMonitors.jsx';
import styles from './App.module.css';

const NAV_TABS = [
  { id: 'overview', label: 'System Overview', icon: LayoutDashboard },
  { id: 'monitors', label: 'Global Monitors', icon: Activity },
  { id: 'users', label: 'User Accounts', icon: Users },
];

function AdminDashboardView() {
  const { adminUser, logout } = useAdminAuth();
  const toast = useToast();
  const [activeTab, setActiveTab] = useState('overview');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [stats, setStats] = useState(null);
  const [broadcastText, setBroadcastText] = useState('');
  const [broadcastLevel, setBroadcastLevel] = useState('info');
  const [broadcastActive, setBroadcastActive] = useState(false);
  const [savingBroadcast, setSavingBroadcast] = useState(false);

  const fetchStats = async () => {
    try {
      const token = localStorage.getItem('adminAuthToken');
      const res = await axios.get('/api/admin/stats', {
        headers: { Authorization: `Bearer ${token}` },
      });
      setStats(res.data);
    } catch (err) {
      console.log('Error fetching admin stats:', err.message);
    }
  };

  const fetchBroadcast = async () => {
    try {
      const token = localStorage.getItem('adminAuthToken');
      const res = await axios.get('/api/admin/broadcast', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const b = res.data?.broadcast;
      if (b) {
        setBroadcastText(b.text || '');
        setBroadcastLevel(b.level || 'info');
        setBroadcastActive(Boolean(b.active));
      }
    } catch {
      // Ignore broadcast init fetch failures
    }
  };

  useEffect(() => {
    fetchStats();
    fetchBroadcast();
    const interval = setInterval(fetchStats, 10000);
    return () => clearInterval(interval);
  }, []);

  const handleSaveBroadcast = async (e) => {
    e.preventDefault();
    setSavingBroadcast(true);
    try {
      const token = localStorage.getItem('adminAuthToken');
      const res = await axios.post(
        '/api/admin/broadcast',
        { text: broadcastText, level: broadcastLevel, active: broadcastActive },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setBroadcastActive(Boolean(res.data?.broadcast?.active));
      toast.success('Broadcast updated', res.data?.message || 'Broadcast state saved.');
    } catch (err) {
      toast.error('Broadcast update failed', err.response?.data?.message || err.message);
    } finally {
      setSavingBroadcast(false);
    }
  };

  const handleClearBroadcast = async () => {
    setSavingBroadcast(true);
    try {
      const token = localStorage.getItem('adminAuthToken');
      await axios.post(
        '/api/admin/broadcast',
        { text: '', level: 'info', active: false },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setBroadcastText('');
      setBroadcastLevel('info');
      setBroadcastActive(false);
      toast.info('Broadcast cleared', 'Removed active system banner from all user sessions.');
    } catch (err) {
      toast.error('Clear failed', err.response?.data?.message || err.message);
    } finally {
      setSavingBroadcast(false);
    }
  };

  const selectTab = (id) => {
    setActiveTab(id);
    setMobileOpen(false);
  };

  const tabTitle = NAV_TABS.find((t) => t.id === activeTab)?.label || 'Platform Command Center';

  return (
    <div className={styles.adminLayout}>
      {mobileOpen && (
        <div className={styles.mobileOverlay} onClick={() => setMobileOpen(false)} />
      )}

      <aside className={`${styles.sidebar} ${mobileOpen ? styles.sidebarOpen : ''}`}>
        <div className={styles.adminBrand}>
          <div className={styles.brandGroup}>
            <div className={styles.shieldIcon}>
              <ShieldCheck size={18} />
            </div>
            <span className={styles.brandText}>DeltaPing</span>
            <span className={styles.adminPill}>Admin</span>
          </div>

          <button
            type="button"
            className={styles.closeMobileBtn}
            onClick={() => setMobileOpen(false)}
            aria-label="Close sidebar"
          >
            <X size={18} />
          </button>
        </div>

        <nav className={styles.navMenu} aria-label="Admin Navigation">
          {NAV_TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                className={`${styles.navItem} ${isActive ? styles.navItemActive : ''}`}
                onClick={() => selectTab(tab.id)}
              >
                <span className={styles.navIcon}>
                  <Icon size={17} />
                </span>
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>

        <div className={styles.sidebarFooter}>
          <div className={styles.adminIdentity}>
            <div className={styles.adminRoleLabel}>Administrator</div>
            <div className={styles.adminName}>{adminUser?.name}</div>
          </div>
          <button
            type="button"
            className={styles.logoutBtn}
            onClick={logout}
            title="Sign out"
            aria-label="Sign out"
          >
            <LogOut size={16} />
          </button>
        </div>
      </aside>

      <div className={styles.mainArea}>
        <header className={styles.topbar}>
          <div className={styles.topbarLeft}>
            <button
              type="button"
              className={styles.menuToggle}
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
            >
              <Menu size={18} />
            </button>
            <span className={styles.topbarTitle}>{tabTitle}</span>
          </div>

          <div className={styles.healthBadge}>
            <Radio size={13} />
            <span>Worker Pool: {stats?.system?.workerStatus || 'HEALTHY'}</span>
          </div>
        </header>

        <main className={styles.mainContent}>
          {activeTab === 'overview' && (
            <>
              <div className={styles.metricsGrid}>
                <div className={styles.metricCard}>
                  <div className={styles.metricTop}>
                    <span>Total Tenants</span>
                    <Users size={15} />
                  </div>
                  <div className={styles.metricValue}>{stats?.users?.total ?? 0}</div>
                </div>

                <div className={styles.metricCard}>
                  <div className={styles.metricTop}>
                    <span>Active Monitors</span>
                    <Activity size={15} style={{ color: 'var(--color-status-keepalive)' }} />
                  </div>
                  <div
                    className={styles.metricValue}
                    style={{ color: 'var(--color-status-keepalive)' }}
                  >
                    {stats?.monitors?.active ?? 0}
                  </div>
                </div>

                <div className={styles.metricCard}>
                  <div className={styles.metricTop}>
                    <span>Open Incidents</span>
                    <AlertTriangle size={15} style={{ color: 'var(--color-status-down)' }} />
                  </div>
                  <div className={styles.metricValue} style={{ color: 'var(--color-status-down)' }}>
                    {stats?.incidents?.open ?? 0}
                  </div>
                </div>

                <div className={styles.metricCard}>
                  <div className={styles.metricTop}>
                    <span>Pings / Hour</span>
                    <Zap size={15} />
                  </div>
                  <div className={styles.metricValue}>{stats?.throughput?.pingsLastHour ?? 0}</div>
                </div>

                <div className={styles.metricCard}>
                  <div className={styles.metricTop}>
                    <span>Active Timers</span>
                    <Clock size={15} />
                  </div>
                  <div className={styles.metricValue}>{stats?.throughput?.activeTimers ?? 0}</div>
                </div>

                <div className={styles.metricCard}>
                  <div className={styles.metricTop}>
                    <span>Heap Memory</span>
                    <Cpu size={15} />
                  </div>
                  <div className={styles.metricValue}>
                    {stats?.system?.heapUsedMB ? `${stats.system.heapUsedMB} MB` : '-'}
                  </div>
                </div>
              </div>

              <div className={styles.archCard}>
                <div className={styles.archTitle}>
                  <Server size={17} style={{ color: 'var(--color-admin-accent)' }} />
                  <span>Runtime &amp; Keep-Alive Telemetry</span>
                </div>
                <div className={styles.archGrid}>
                  <div className={styles.archItem}>
                    <div className={styles.archLabel}>Node.js Runtime</div>
                    <div className={styles.archValue}>{stats?.system?.nodeVersion || 'v20+'}</div>
                  </div>
                  <div className={styles.archItem}>
                    <div className={styles.archLabel}>Process Uptime</div>
                    <div className={styles.archValue}>
                      {stats?.system?.uptimeSeconds !== undefined
                        ? `${Math.floor(stats.system.uptimeSeconds / 60)} mins`
                        : 'Active'}
                    </div>
                  </div>
                  <div className={styles.archItem}>
                    <div className={styles.archLabel}>Render Self-Keep-Alive</div>
                    <div className={styles.archValue} style={{ color: 'var(--color-status-up)' }}>
                      12m Heartbeat Enabled
                    </div>
                  </div>
                  <div className={styles.archItem}>
                    <div className={styles.archLabel}>Heartbeat TTL Policy</div>
                    <div className={styles.archValue}>30 Days Rolling Purge</div>
                  </div>
                </div>
              </div>

              <div className={styles.archCard}>
                <div className={styles.broadcastHeader}>
                  <div className={styles.archTitle} style={{ marginBottom: 0 }}>
                    <Megaphone size={17} style={{ color: 'var(--color-admin-accent)' }} />
                    <span>Global System Broadcast Banner</span>
                  </div>
                  <span
                    className={`${styles.broadcastBadge} ${
                      broadcastActive ? styles.broadcastBadgeOn : ''
                    }`}
                  >
                    {broadcastActive ? 'Live on User Dashboards' : 'Inactive'}
                  </span>
                </div>

                <form className={styles.broadcastForm} onSubmit={handleSaveBroadcast}>
                  <div className={styles.broadcastControls}>
                    <input
                      type="text"
                      className={styles.broadcastInput}
                      placeholder="Announcement shown across all active DeltaPing user workspaces..."
                      value={broadcastText}
                      onChange={(e) => setBroadcastText(e.target.value)}
                    />
                    <select
                      className={styles.broadcastSelect}
                      value={broadcastLevel}
                      onChange={(e) => setBroadcastLevel(e.target.value)}
                      aria-label="Broadcast severity level"
                    >
                      <option value="info">Info (Blue)</option>
                      <option value="warning">Warning (Amber)</option>
                      <option value="critical">Critical (Red)</option>
                    </select>
                  </div>

                  <div className={styles.broadcastFooter}>
                    <label className={styles.broadcastCheck}>
                      <input
                        type="checkbox"
                        checked={broadcastActive}
                        onChange={(e) => setBroadcastActive(e.target.checked)}
                      />
                      <span>Enable live banner immediately (pushed via SSE)</span>
                    </label>

                    <div className={styles.broadcastBtns}>
                      <button
                        type="button"
                        className={styles.btnClearBroadcast}
                        disabled={savingBroadcast}
                        onClick={handleClearBroadcast}
                      >
                        <Trash2 size={14} />
                        <span>Clear</span>
                      </button>
                      <button
                        type="submit"
                        className={styles.btnSaveBroadcast}
                        disabled={savingBroadcast}
                      >
                        <Send size={14} />
                        <span>{savingBroadcast ? 'Publishing...' : 'Publish Broadcast'}</span>
                      </button>
                    </div>
                  </div>
                </form>
              </div>
            </>
          )}

          {activeTab === 'monitors' && <AdminMonitors />}
          {activeTab === 'users' && <AdminUsers />}
        </main>
      </div>
    </div>
  );
}

function MainAdminApp() {
  const { adminUser, loading } = useAdminAuth();

  if (loading) {
    return (
      <div
        style={{
          minHeight: '100vh',
          width: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: 'var(--color-bg-base)',
          color: 'var(--color-text-secondary)',
        }}
      >
        Authenticating administrator session...
      </div>
    );
  }

  if (!adminUser) {
    return <AdminLogin />;
  }

  return <AdminDashboardView />;
}

export default function App() {
  return (
    <ToastProvider>
      <AdminAuthProvider>
        <MainAdminApp />
      </AdminAuthProvider>
    </ToastProvider>
  );
}
