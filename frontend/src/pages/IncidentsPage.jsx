import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { CheckCircle2, AlertTriangle, RefreshCw } from 'lucide-react';
import styles from './IncidentsPage.module.css';

export default function IncidentsPage({ onSelectMonitor }) {
  const [incidents, setIncidents] = useState([]);
  const [filter, setFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);

  const fetchIncidents = async () => {
    try {
      const token = localStorage.getItem('authToken');
      const res = await axios.get('/api/monitors/incidents/all', {
        headers: { Authorization: `Bearer ${token}` },
      });
      setIncidents(res.data.incidents || []);
    } catch (err) {
      console.error('Error fetching incidents:', err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchIncidents();
  }, []);

  const filtered = incidents.filter((inc) =>
    filter === 'ALL' ? true : inc.status === filter
  );

  return (
    <div className={styles.pageWrap}>
      <div className={styles.toolbar}>
        <div className={styles.filterGroup}>
          {['ALL', 'OPEN', 'RESOLVED'].map((f) => (
            <button
              key={f}
              type="button"
              className={`${styles.filterBtn} ${filter === f ? styles.filterBtnActive : ''}`}
              onClick={() => setFilter(f)}
            >
              {f === 'ALL' ? `All Incidents (${incidents.length})` : f}
            </button>
          ))}
        </div>

        <button
          type="button"
          className={styles.filterBtn}
          style={{
            backgroundColor: 'var(--color-bg-surface)',
            border: '1px solid var(--color-border-subtle)',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
          }}
          onClick={fetchIncidents}
        >
          <RefreshCw size={14} />
          <span>Refresh</span>
        </button>
      </div>

      {loading ? (
        <div style={{ padding: '48px', textAlign: 'center', color: 'var(--color-text-secondary)' }}>
          Loading incident log...
        </div>
      ) : filtered.length === 0 ? (
        <div className={styles.emptyCard}>
          <div className={styles.emptyIcon}>
            <CheckCircle2 size={24} />
          </div>
          <h2 style={{ fontSize: '1.125rem', fontWeight: 700, marginBottom: '6px' }}>
            All Systems Operational
          </h2>
          <p style={{ fontSize: '0.875rem', color: 'var(--color-text-secondary)', maxWidth: '420px' }}>
            No downtime incidents have been recorded across your monitors.
          </p>
        </div>
      ) : (
        <div className={styles.tableCard}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Status</th>
                <th>Affected Monitor</th>
                <th>Root Cause</th>
                <th>Started</th>
                <th>Duration</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((inc) => (
                <tr
                  key={inc._id}
                  className={styles.rowClick}
                  onClick={() => onSelectMonitor(inc.monitorId)}
                >
                  <td>
                    {inc.status === 'OPEN' ? (
                      <span className={styles.badgeOpen}>
                        <AlertTriangle size={12} />
                        <span>OPEN</span>
                      </span>
                    ) : (
                      <span className={styles.badgeResolved}>
                        <CheckCircle2 size={12} />
                        <span>RESOLVED</span>
                      </span>
                    )}
                  </td>
                  <td>
                    <div style={{ fontWeight: 600 }}>{inc.monitorName}</div>
                    <div className={styles.mono}>{inc.monitorUrl}</div>
                  </td>
                  <td style={{ color: 'var(--color-status-down)' }}>{inc.errorCause}</td>
                  <td className={styles.mono}>{new Date(inc.startedAt).toLocaleString()}</td>
                  <td className={styles.mono}>
                    {inc.durationSeconds
                      ? `${Math.max(1, Math.round(inc.durationSeconds / 60))} min`
                      : 'Active Outage'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

