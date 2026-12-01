import React, { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import {
  Search,
  CheckCircle2,
  XCircle,
  PauseCircle,
  Zap,
  Pause,
  Play,
  Trash2,
} from 'lucide-react';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import { useToast } from '../context/ToastContext.jsx';
import styles from './AdminMonitors.module.css';

export default function AdminMonitors() {
  const toast = useToast();
  const [monitors, setMonitors] = useState([]);
  const [search, setSearch] = useState('');
  const [failingOnly, setFailingOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const fetchMonitors = useCallback(async () => {
    try {
      const token = localStorage.getItem('adminAuthToken');
      const res = await axios.get('/api/admin/monitors', {
        headers: { Authorization: `Bearer ${token}` },
        params: { search, failingOnly },
      });
      setMonitors(res.data.monitors || []);
    } catch (err) {
      console.error('Error fetching admin monitors:', err.message);
    } finally {
      setLoading(false);
    }
  }, [search, failingOnly]);

  useEffect(() => {
    fetchMonitors();
  }, [fetchMonitors]);

  const handleToggleMonitor = async (m) => {
    try {
      const token = localStorage.getItem('adminAuthToken');
      const res = await axios.patch(
        `/api/admin/monitors/${m._id}/toggle`,
        {},
        { headers: { Authorization: `Bearer ${token}` } }
      );
      toast.info(
        res.data.status === 'PAUSED' ? 'Monitor paused' : 'Monitor resumed',
        `"${m.name}" is now ${res.data.status.toLowerCase()}.`
      );
      fetchMonitors();
    } catch (err) {
      toast.error('Moderation failed', err.response?.data?.message || err.message);
    }
  };

  const handleDeleteMonitor = async () => {
    if (!deleteTarget) return;
    try {
      const token = localStorage.getItem('adminAuthToken');
      await axios.delete(`/api/admin/monitors/${deleteTarget._id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      toast.success('Monitor removed', `"${deleteTarget.name}" was deleted by admin.`);
      setDeleteTarget(null);
      fetchMonitors();
    } catch (err) {
      toast.error('Delete failed', err.response?.data?.message || err.message);
    }
  };

  return (
    <div className={styles.container}>
      <div className={styles.searchBar}>
        <div className={styles.searchBox}>
          <span className={styles.searchIcon}>
            <Search size={15} />
          </span>
          <input
            type="text"
            className={styles.searchInput}
            placeholder="Filter global monitors by name or URL..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search global monitors"
          />
        </div>

        <label className={styles.checkboxLabel}>
          <input
            type="checkbox"
            checked={failingOnly}
            onChange={(e) => setFailingOnly(e.target.checked)}
          />
          <span>Show failing endpoints only</span>
        </label>
      </div>

      <div className={styles.tableCard}>
        {loading ? (
          <div style={{ textAlign: 'center', padding: '48px', color: 'var(--color-text-secondary)' }}>
            Loading global fleet monitors...
          </div>
        ) : monitors.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '48px', color: 'var(--color-text-secondary)' }}>
            No monitors matched your filters.
          </div>
        ) : (
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Monitor Name &amp; Target</th>
                <th>Owner Email</th>
                <th>Status</th>
                <th>Interval</th>
                <th>Last Latency</th>
                <th>Last Probe</th>
                <th style={{ textAlign: 'right' }}>Moderation</th>
              </tr>
            </thead>
            <tbody>
              {monitors.map((m) => (
                <tr key={m._id}>
                  <td>
                    <div style={{ fontWeight: 600 }}>{m.name}</div>
                    <div
                      style={{
                        fontSize: '0.75rem',
                        color: 'var(--color-text-secondary)',
                        fontFamily: 'var(--font-mono)',
                      }}
                    >
                      {m.url}
                    </div>
                  </td>
                  <td style={{ fontSize: '0.8125rem', color: 'var(--color-text-secondary)' }}>
                    {m.userId?.email || 'N/A'}
                  </td>
                  <td>
                    <span
                      className={`${styles.statusPill} ${
                        m.status === 'UP'
                          ? styles.statusUp
                          : m.status === 'DOWN'
                          ? styles.statusDown
                          : styles.statusPaused
                      }`}
                    >
                      {m.status === 'UP' ? (
                        <CheckCircle2 size={12} />
                      ) : m.status === 'DOWN' ? (
                        <XCircle size={12} />
                      ) : (
                        <PauseCircle size={12} />
                      )}
                      <span>{m.status}</span>
                    </span>
                    {m.lastColdBootDetected && (
                      <span className={styles.coldbootTag}>
                        <Zap size={10} />
                        <span>Cold Boot</span>
                      </span>
                    )}
                  </td>
                  <td style={{ fontFamily: 'var(--font-mono)' }}>
                    {Math.round(m.interval / 60)}m
                  </td>
                  <td style={{ fontFamily: 'var(--font-mono)', fontWeight: 600 }}>
                    {m.lastLatencyMs ? `${m.lastLatencyMs} ms` : '-'}
                  </td>
                  <td
                    style={{
                      fontSize: '0.75rem',
                      color: 'var(--color-text-secondary)',
                      fontFamily: 'var(--font-mono)',
                    }}
                  >
                    {m.lastCheckedAt ? new Date(m.lastCheckedAt).toLocaleTimeString() : 'Pending'}
                  </td>
                  <td>
                    <div className={styles.actionsRow}>
                      <button
                        type="button"
                        className={styles.btnAction}
                        onClick={() => handleToggleMonitor(m)}
                      >
                        {m.status === 'PAUSED' ? <Play size={12} /> : <Pause size={12} />}
                        <span>{m.status === 'PAUSED' ? 'Resume' : 'Pause'}</span>
                      </button>
                      <button
                        type="button"
                        className={`${styles.btnAction} ${styles.btnDanger}`}
                        onClick={() => setDeleteTarget(m)}
                        aria-label={`Delete ${m.name}`}
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Tenant Monitor"
        message={`Permanently delete "${deleteTarget?.name}" (${deleteTarget?.url}) owned by ${deleteTarget?.userId?.email || 'user'}?`}
        confirmLabel="Delete Monitor"
        variant="danger"
        onConfirm={handleDeleteMonitor}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
