import React, { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import {
  Activity,
  CheckCircle2,
  XCircle,
  Zap,
  PauseCircle,
  Search,
  RefreshCw,
  Play,
  Pause,
  Edit3,
  Trash2,
  Plus,
} from 'lucide-react';
import StatusBadge from '../components/StatusBadge.jsx';
import UptimeStrip from '../components/UptimeStrip.jsx';
import MonitorModal from '../components/MonitorModal.jsx';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import { useToast } from '../context/ToastContext.jsx';
import styles from './DashboardPage.module.css';

export default function DashboardPage({
  onSelectMonitor,
  onOpenNewModal,
  onStatsChange,
  refreshKey,
  lastMonitorEvent,
}) {
  const toast = useToast();
  const [monitors, setMonitors] = useState([]);
  const [stats, setStats] = useState({ total: 0, up: 0, down: 0, paused: 0, keepAlive: 0 });
  const [filter, setFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [pingingId, setPingingId] = useState(null);
  const [editingMonitor, setEditingMonitor] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const fetchMonitors = useCallback(async () => {
    try {
      const token = localStorage.getItem('authToken');
      const res = await axios.get('/api/monitors', {
        headers: { Authorization: `Bearer ${token}` },
        params: { status: filter, search },
      });
      setMonitors(res.data.monitors || []);
      if (res.data.stats) {
        setStats(res.data.stats);
        if (onStatsChange) onStatsChange(res.data.stats);
      }
    } catch (err) {
      console.error('Error fetching monitors:', err.message);
    } finally {
      setLoading(false);
    }
  }, [filter, search, onStatsChange]);

  useEffect(() => {
    fetchMonitors();
    const timer = setInterval(fetchMonitors, 20000);
    return () => clearInterval(timer);
  }, [fetchMonitors, refreshKey]);

  useEffect(() => {
    if (!lastMonitorEvent?.monitorId) return;
    setMonitors((prev) =>
      prev.map((m) => {
        if (m._id !== lastMonitorEvent.monitorId) return m;
        const isNewCheck =
          lastMonitorEvent.lastCheckedAt &&
          lastMonitorEvent.lastCheckedAt !== m.lastCheckedAt;
        const nextHeartbeats = isNewCheck
          ? [
              ...(m.recentHeartbeats || []),
              {
                _id: `sse-${lastMonitorEvent._ts}`,
                status: lastMonitorEvent.status,
                latencyMs: lastMonitorEvent.latencyMs,
                statusCode: lastMonitorEvent.statusCode,
                isColdBoot: lastMonitorEvent.isColdBoot,
                createdAt: lastMonitorEvent.lastCheckedAt,
              },
            ].slice(-24)
          : m.recentHeartbeats;

        return {
          ...m,
          status: lastMonitorEvent.status ?? m.status,
          lastLatencyMs: lastMonitorEvent.latencyMs ?? m.lastLatencyMs,
          lastStatusCode: lastMonitorEvent.statusCode ?? m.lastStatusCode,
          lastColdBootDetected: lastMonitorEvent.isColdBoot ?? m.lastColdBootDetected,
          uptime24h: lastMonitorEvent.uptime24h ?? m.uptime24h,
          maintenanceUntil:
            lastMonitorEvent.maintenanceUntil !== undefined
              ? lastMonitorEvent.maintenanceUntil
              : m.maintenanceUntil,
          lastCheckedAt: lastMonitorEvent.lastCheckedAt ?? m.lastCheckedAt,
          recentHeartbeats: nextHeartbeats,
        };
      })
    );
  }, [lastMonitorEvent]);

  const handleToggle = async (e, monitor) => {
    e.stopPropagation();
    try {
      const token = localStorage.getItem('authToken');
      const res = await axios.patch(
        `/api/monitors/${monitor._id}/toggle`,
        {},
        { headers: { Authorization: `Bearer ${token}` } }
      );
      toast.info(
        res.data.status === 'PAUSED' ? 'Monitor paused' : 'Monitor resumed',
        `"${monitor.name}" is now ${res.data.status.toLowerCase()}.`
      );
      fetchMonitors();
    } catch (err) {
      toast.error('Toggle failed', err.response?.data?.message || err.message);
    }
  };

  const handleTestPing = async (e, monitor) => {
    e.stopPropagation();
    setPingingId(monitor._id);
    try {
      const token = localStorage.getItem('authToken');
      const res = await axios.post(
        `/api/monitors/${monitor._id}/test`,
        {},
        { headers: { Authorization: `Bearer ${token}` } }
      );
      const d = res.data;
      if (d.isColdBoot) {
        toast.warning(
          `Cold boot wakeup (${d.latencyMs}ms)`,
          `"${monitor.name}" responded HTTP ${d.statusCode || 200} after waking from sleep.`
        );
      } else if (d.status === 'UP') {
        toast.success(
          `Ping OK - ${d.latencyMs}ms`,
          `"${monitor.name}" returned HTTP ${d.statusCode}.`
        );
      } else {
        toast.error(
          `Ping failed (${d.status})`,
          d.errorMessage || `HTTP ${d.statusCode || 'Timeout'}`
        );
      }
      fetchMonitors();
    } catch (err) {
      toast.error('Ping request failed', err.response?.data?.message || err.message);
    } finally {
      setPingingId(null);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const token = localStorage.getItem('authToken');
      await axios.delete(`/api/monitors/${deleteTarget._id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      toast.success('Monitor deleted', `"${deleteTarget.name}" and its logs were removed.`);
      setDeleteTarget(null);
      fetchMonitors();
    } catch (err) {
      toast.error('Delete failed', err.response?.data?.message || err.message);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className={styles.pageWrap}>
      {/* Full-width KPI summary */}
      <section className={styles.statsGrid} aria-label="Fleet summary">
        <div className={styles.statCard}>
          <div className={styles.statTop}>
            <span>Total Monitors</span>
            <Activity size={16} />
          </div>
          <div className={styles.statValue}>{stats.total}</div>
        </div>

        <div className={styles.statCard}>
          <div className={styles.statTop}>
            <span>Operational</span>
            <CheckCircle2 size={16} style={{ color: 'var(--color-status-up)' }} />
          </div>
          <div className={styles.statValue} style={{ color: 'var(--color-status-up)' }}>
            {stats.up}
          </div>
        </div>

        <div className={styles.statCard}>
          <div className={styles.statTop}>
            <span>Down / Outages</span>
            <XCircle size={16} style={{ color: 'var(--color-status-down)' }} />
          </div>
          <div className={styles.statValue} style={{ color: 'var(--color-status-down)' }}>
            {stats.down}
          </div>
        </div>

        <div className={styles.statCard}>
          <div className={styles.statTop}>
            <span>Keep-Alive Fleet</span>
            <Zap size={16} style={{ color: 'var(--color-status-keepalive)' }} />
          </div>
          <div className={styles.statValue} style={{ color: 'var(--color-status-keepalive)' }}>
            {stats.keepAlive}
          </div>
        </div>

        <div className={styles.statCard}>
          <div className={styles.statTop}>
            <span>Paused</span>
            <PauseCircle size={16} style={{ color: 'var(--color-status-paused)' }} />
          </div>
          <div className={styles.statValue} style={{ color: 'var(--color-status-paused)' }}>
            {stats.paused}
          </div>
        </div>
      </section>

      {/* Toolbar */}
      <div className={styles.toolbar}>
        <div className={styles.filterGroup} role="tablist" aria-label="Filter monitors by status">
          {[
            { id: 'ALL', label: `All (${stats.total})` },
            { id: 'UP', label: `Online (${stats.up})` },
            { id: 'DOWN', label: `Down (${stats.down})` },
            { id: 'PAUSED', label: `Paused (${stats.paused})` },
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              role="tab"
              aria-selected={filter === f.id}
              className={`${styles.filterBtn} ${filter === f.id ? styles.filterBtnActive : ''}`}
              onClick={() => setFilter(f.id)}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className={styles.searchRow}>
          <div className={styles.searchBox}>
            <span className={styles.searchIcon}>
              <Search size={15} />
            </span>
            <input
              type="text"
              className={styles.searchInput}
              placeholder="Filter by monitor name or URL..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Search monitors"
            />
          </div>

          <button type="button" className={styles.btnRefresh} onClick={fetchMonitors}>
            <RefreshCw size={14} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Fleet Table or Empty / Loading State */}
      {loading ? (
        <div className={styles.tableWrapper}>
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className={styles.skeletonRow}>
              <div className={styles.skeletonPulse} style={{ width: '28%' }} />
              <div className={styles.skeletonPulse} style={{ width: '14%' }} />
              <div className={styles.skeletonPulse} style={{ width: '24%' }} />
              <div className={styles.skeletonPulse} style={{ width: '12%' }} />
              <div className={styles.skeletonPulse} style={{ width: '14%', marginLeft: 'auto' }} />
            </div>
          ))}
        </div>
      ) : monitors.length === 0 ? (
        <div className={styles.emptyState}>
          <div className={styles.emptyIconWrap}>
            <Zap size={24} />
          </div>
          <h2 className={styles.emptyTitle}>
            {search || filter !== 'ALL' ? 'No matching monitors' : 'No monitors configured yet'}
          </h2>
          <p className={styles.emptyText}>
            {search || filter !== 'ALL'
              ? 'Try clearing your search query or switching back to All Monitors.'
              : 'Add your Render, Railway, or custom web endpoint with our 14-minute anti-sleep preset to keep free containers warm around the clock.'}
          </p>
          {!search && filter === 'ALL' && (
            <button type="button" className={styles.emptyBtn} onClick={onOpenNewModal}>
              <Plus size={16} />
              <span>Add Render Keep-Alive Monitor</span>
            </button>
          )}
        </div>
      ) : (
        <div className={styles.tableWrapper}>
          <table className={styles.fleetTable}>
            <thead>
              <tr>
                <th>Monitor</th>
                <th>Status</th>
                <th>Recent Checks (24h)</th>
                <th>Schedule</th>
                <th>Latency</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {monitors.map((m) => (
                <tr
                  key={m._id}
                  className={styles.fleetRow}
                  onClick={() => onSelectMonitor(m._id)}
                >
                  <td>
                    <div className={styles.monitorTitleCell}>
                      <div className={styles.nameLine}>
                        <span className={styles.monitorName}>{m.name}</span>
                        {m.type === 'tcp' && (
                          <span className={styles.protocolTag}>TCP:{m.port}</span>
                        )}
                        {m.type === 'dns' && (
                          <span className={styles.protocolTag}>DNS:{m.dnsRecordType || 'A'}</span>
                        )}
                        {m.isKeepAlive && !['tcp', 'dns'].includes(m.type) && (
                          <span className={styles.keepAliveTag}>
                            <Zap size={10} />
                            <span>Keep-Alive</span>
                          </span>
                        )}
                      </div>
                      <span className={styles.monitorUrl}>
                        {m.type === 'tcp' ? `${m.url}:${m.port}` : m.url}
                      </span>
                    </div>
                  </td>

                  <td>
                    <StatusBadge
                      status={m.status}
                      isColdBoot={m.lastColdBootDetected}
                      maintenanceUntil={m.maintenanceUntil}
                    />
                  </td>

                  <td className={styles.stripCell}>
                    <UptimeStrip heartbeats={m.recentHeartbeats || []} slots={24} />
                    <div className={styles.stripMeta}>
                      <span>{m.uptime24h ?? m.computedUptime ?? 100}% (24h)</span>
                      <span>
                        {m.lastCheckedAt
                          ? new Date(m.lastCheckedAt).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })
                          : 'Pending'}
                      </span>
                    </div>
                  </td>

                  <td>
                    <div className={styles.monoCell}>
                      Every {Math.round(m.interval / 60)}m
                    </div>
                    <div className={styles.subMeta}>
                      {m.type === 'tcp'
                        ? `TCP:${m.port}`
                        : m.type === 'dns'
                        ? `DNS ${m.dnsRecordType || 'A'}`
                        : m.method || 'HEAD'}
                      {m.activeHours?.enabled ? ' · Daytime only' : ' · 24/7'}
                    </div>
                  </td>

                  <td>
                    <div className={styles.monoCell}>
                      {m.lastLatencyMs ? `${m.lastLatencyMs} ms` : '-'}
                    </div>
                    <div className={styles.subMeta}>
                      {m.type === 'tcp'
                        ? m.status === 'UP'
                          ? `Port ${m.port} open`
                          : 'Port closed'
                        : m.type === 'dns'
                        ? m.status === 'UP'
                          ? `${m.dnsRecordType || 'A'} resolved`
                          : 'DNS failed'
                        : m.lastStatusCode
                        ? `HTTP ${m.lastStatusCode}`
                        : 'Awaiting probe'}
                    </div>
                  </td>

                  <td onClick={(e) => e.stopPropagation()}>
                    <div className={styles.actionsCell}>
                      <button
                        type="button"
                        className={styles.iconBtn}
                        disabled={pingingId === m._id}
                        onClick={(e) => handleTestPing(e, m)}
                        title="Send immediate ping"
                      >
                        <Zap size={13} />
                        <span>{pingingId === m._id ? 'Pinging...' : 'Ping'}</span>
                      </button>

                      <button
                        type="button"
                        className={styles.iconBtn}
                        onClick={() => setEditingMonitor(m)}
                        title="Edit monitor"
                        aria-label={`Edit ${m.name}`}
                      >
                        <Edit3 size={13} />
                      </button>

                      <button
                        type="button"
                        className={styles.iconBtn}
                        onClick={(e) => handleToggle(e, m)}
                        title={m.status === 'PAUSED' ? 'Resume monitor' : 'Pause monitor'}
                        aria-label={m.status === 'PAUSED' ? `Resume ${m.name}` : `Pause ${m.name}`}
                      >
                        {m.status === 'PAUSED' ? <Play size={13} /> : <Pause size={13} />}
                      </button>

                      <button
                        type="button"
                        className={`${styles.iconBtn} ${styles.iconBtnDanger}`}
                        onClick={() => setDeleteTarget(m)}
                        title="Delete monitor"
                        aria-label={`Delete ${m.name}`}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {editingMonitor && (
        <MonitorModal
          monitor={editingMonitor}
          onClose={() => setEditingMonitor(null)}
          onSaved={() => {
            setEditingMonitor(null);
            fetchMonitors();
          }}
        />
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Monitor"
        message={`Are you sure you want to delete "${deleteTarget?.name}"? All recorded heartbeats and incident history will be permanently removed.`}
        confirmLabel="Delete Monitor"
        variant="danger"
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
