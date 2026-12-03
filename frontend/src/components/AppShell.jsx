import React, { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bell,
  Globe,
  Settings,
  Plus,
  Menu,
  X,
  LogOut,
  Radio,
  Zap,
  Info,
  ShieldAlert,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import styles from './AppShell.module.css';

const NAV_ITEMS = [
  { id: 'monitors', label: 'Monitors', icon: Activity },
  { id: 'incidents', label: 'Incidents', icon: AlertTriangle },
  { id: 'alerts', label: 'Alert Channels', icon: Bell },
  { id: 'status-pages', label: 'Status Pages', icon: Globe },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export default function AppShell({
  activeView,
  onNavigate,
  onNewMonitor,
  downCount = 0,
  monitorCount = 0,
  backendHealth,
  sseConnected = false,
  broadcast = null,
  pageTitle,
  children,
}) {
  const { user, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleSelectNav = (id) => {
    onNavigate(id);
    setMobileOpen(false);
  };

  return (
    <div className={styles.shell}>
      {mobileOpen && (
        <div className={styles.mobileOverlay} onClick={() => setMobileOpen(false)} />
      )}

      <aside className={`${styles.sidebar} ${mobileOpen ? styles.sidebarOpen : ''}`}>
        <div className={styles.brandRow}>
          <button
            type="button"
            className={styles.brandLink}
            onClick={() => handleSelectNav('monitors')}
          >
            <div className={styles.brandIcon}>
              <Zap size={18} strokeWidth={2.2} />
            </div>
            <span className={styles.brandName}>DeltaPing</span>
          </button>

          <button
            type="button"
            className={styles.closeMobileBtn}
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation"
          >
            <X size={18} />
          </button>
        </div>

        <nav className={styles.navList} aria-label="Primary Navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeView === item.id;
            const badge =
              item.id === 'monitors'
                ? monitorCount
                : item.id === 'incidents' && downCount > 0
                ? downCount
                : null;

            return (
              <button
                key={item.id}
                type="button"
                className={`${styles.navItem} ${isActive ? styles.navItemActive : ''}`}
                onClick={() => handleSelectNav(item.id)}
              >
                <span className={styles.navLeft}>
                  <span className={styles.navIcon}>
                    <Icon size={17} strokeWidth={1.85} />
                  </span>
                  <span>{item.label}</span>
                </span>
                {badge !== null && (
                  <span
                    className={`${styles.navBadge} ${
                      item.id === 'incidents' && downCount > 0 ? styles.navBadgeAlert : ''
                    }`}
                  >
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className={styles.sidebarFooter}>
          <div className={styles.engineStatusCard}>
            <div className={styles.engineIcon}>
              <Radio size={18} />
            </div>
            <div>
              <div className={styles.engineTitle}>Render Keep-Alive</div>
              <div className={styles.engineSub}>
                {backendHealth ? 'Self-pinger active (12m)' : 'Engine standby'}
              </div>
            </div>
          </div>

          <div className={styles.userRow}>
            <div className={styles.userInfo}>
              {user?.profilePic || user?.avatar ? (
                <img
                  src={user.profilePic || user.avatar}
                  alt={user.name}
                  className={styles.avatarImg}
                />
              ) : (
                <div className={styles.avatarFallback}>
                  {user?.name ? user.name[0].toUpperCase() : 'U'}
                </div>
              )}
              <div className={styles.userText}>
                <div className={styles.userName}>{user?.name}</div>
                <div className={styles.userEmail}>{user?.email}</div>
              </div>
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
        </div>
      </aside>

      <div className={styles.mainArea}>
        <header className={styles.topbar}>
          <div className={styles.topbarLeft}>
            <button
              type="button"
              className={styles.menuToggle}
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
            >
              <Menu size={18} />
            </button>
            <span className={styles.topbarTitle}>{pageTitle}</span>
          </div>

          <div className={styles.topbarRight}>
            <div className={styles.liveIndicator}>
              <Activity size={14} />
              <span>
                {sseConnected
                  ? 'Live Stream Active'
                  : backendHealth
                  ? 'Probe Engine Online'
                  : 'Connecting...'}
              </span>
            </div>

            <button type="button" className={styles.btnCreate} onClick={onNewMonitor}>
              <Plus size={16} strokeWidth={2.2} />
              <span>New Monitor</span>
            </button>
          </div>
        </header>

        {broadcast?.active && broadcast?.text && (
          <div
            className={`${styles.broadcastBanner} ${
              broadcast.level === 'critical'
                ? styles.broadcastCritical
                : broadcast.level === 'warning'
                ? styles.broadcastWarning
                : styles.broadcastInfo
            }`}
            role="status"
          >
            {broadcast.level === 'critical' ? (
              <ShieldAlert size={16} />
            ) : broadcast.level === 'warning' ? (
              <AlertTriangle size={16} />
            ) : (
              <Info size={16} />
            )}
            <span>{broadcast.text}</span>
          </div>
        )}

        <main className={styles.contentCanvas}>{children}</main>
      </div>
    </div>
  );
}

