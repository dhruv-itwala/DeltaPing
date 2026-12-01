import React, { useState, useEffect, Suspense, lazy } from 'react';
import axios from 'axios';
import { AuthProvider, useAuth } from './context/AuthContext.jsx';
import { ToastProvider } from './context/ToastContext.jsx';
import AppShell from './components/AppShell.jsx';
import MonitorModal from './components/MonitorModal.jsx';
import LandingPage from './pages/LandingPage.jsx';
import LoginPage from './pages/LoginPage.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import IncidentsPage from './pages/IncidentsPage.jsx';
import AlertsPage from './pages/AlertsPage.jsx';
import StatusPagesPage from './pages/StatusPagesPage.jsx';
import PublicStatusView from './pages/PublicStatusView.jsx';
import SettingsPage from './pages/SettingsPage.jsx';
import styles from './App.module.css';

const MonitorDetailPage = lazy(() => import('./pages/MonitorDetailPage.jsx'));

const VIEW_TITLES = {
  monitors: 'Monitor Fleet',
  incidents: 'Incident Log',
  alerts: 'Email Alerts',
  'status-pages': 'Public Status Pages',
  settings: 'Workspace Settings',
};

function MainApp() {
  const { user, loading } = useAuth();
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [showNewMonitorModal, setShowNewMonitorModal] = useState(false);
  const [activeView, setActiveView] = useState('monitors');
  const [selectedMonitorId, setSelectedMonitorId] = useState(null);
  const [publicSlug, setPublicSlug] = useState(() => {
    const match = window.location.pathname.match(/^\/status\/([a-zA-Z0-9-]+)$/);
    return match ? match[1] : null;
  });
  const [backendHealth, setBackendHealth] = useState(null);
  const [fleetStats, setFleetStats] = useState({ total: 0, down: 0 });
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    axios
      .get('/api/health')
      .then((res) => setBackendHealth(res.data))
      .catch(() => setBackendHealth(null));
  }, []);

  useEffect(() => {
    if (!showLoginModal) return;
    const handleEsc = (e) => {
      if (e.key === 'Escape') setShowLoginModal(false);
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [showLoginModal]);

  if (publicSlug) {
    return (
      <PublicStatusView
        slug={publicSlug}
        onBack={() => {
          window.history.pushState({}, '', '/');
          setPublicSlug(null);
        }}
      />
    );
  }

  if (loading) {
    return <div className={styles.loadingScreen}>Loading DeltaPing workspace...</div>;
  }

  if (!user) {
    return (
      <>
        <LandingPage onOpenLogin={() => setShowLoginModal(true)} backendHealth={backendHealth} />

        {showLoginModal && (
          <div
            className={styles.modalBackdrop}
            onClick={(e) => {
              if (e.target === e.currentTarget) setShowLoginModal(false);
            }}
          >
            <LoginPage
              onSuccess={() => setShowLoginModal(false)}
              onClose={() => setShowLoginModal(false)}
            />
          </div>
        )}
      </>
    );
  }

  const handleNavigate = (viewId) => {
    setActiveView(viewId);
    setSelectedMonitorId(null);
  };

  const currentTitle = selectedMonitorId
    ? 'Monitor Telemetry'
    : VIEW_TITLES[activeView] || 'Dashboard';

  return (
    <>
      <AppShell
        activeView={activeView}
        onNavigate={handleNavigate}
        onNewMonitor={() => setShowNewMonitorModal(true)}
        downCount={fleetStats.down}
        monitorCount={fleetStats.total}
        backendHealth={backendHealth}
        pageTitle={currentTitle}
      >
        {activeView === 'monitors' && selectedMonitorId && (
          <Suspense
            fallback={
              <div style={{ padding: '48px', textAlign: 'center', color: 'var(--color-text-secondary)' }}>
                Loading telemetry view...
              </div>
            }
          >
            <MonitorDetailPage
              monitorId={selectedMonitorId}
              onBack={() => {
                setSelectedMonitorId(null);
                setRefreshKey((k) => k + 1);
              }}
            />
          </Suspense>
        )}

        {activeView === 'monitors' && !selectedMonitorId && (
          <DashboardPage
            refreshKey={refreshKey}
            onSelectMonitor={(id) => setSelectedMonitorId(id)}
            onOpenNewModal={() => setShowNewMonitorModal(true)}
            onStatsChange={(s) => setFleetStats(s)}
          />
        )}

        {activeView === 'incidents' && (
          <IncidentsPage
            onSelectMonitor={(id) => {
              setActiveView('monitors');
              setSelectedMonitorId(id);
            }}
          />
        )}

        {activeView === 'alerts' && <AlertsPage />}

        {activeView === 'status-pages' && (
          <StatusPagesPage
            onPreviewSlug={(slug) => {
              window.history.pushState({}, '', `/status/${slug}`);
              setPublicSlug(slug);
            }}
          />
        )}

        {activeView === 'settings' && (
          <SettingsPage monitorCount={fleetStats.total} backendHealth={backendHealth} />
        )}
      </AppShell>

      {showNewMonitorModal && (
        <MonitorModal
          onClose={() => setShowNewMonitorModal(false)}
          onSaved={() => {
            setShowNewMonitorModal(false);
            setActiveView('monitors');
            setSelectedMonitorId(null);
            setRefreshKey((k) => k + 1);
          }}
        />
      )}
    </>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <MainApp />
      </AuthProvider>
    </ToastProvider>
  );
}
